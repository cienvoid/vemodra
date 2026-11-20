import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Modal,
  Dimensions,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  PanResponder,
  Animated,
  Platform,
  StatusBar,
} from 'react-native';
import {
  ChevronDown,
  Heart,
  MoreVertical,
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Repeat1,
  FileText,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePlayerStore, usePlaybackPosition } from '../../store/usePlayerStore';
import { GRADIENTS, PALETTE } from '../../theme/colors';
import { TactileButton } from '../common/TactileButton';
import { TrackMenuModal } from './TrackMenuModal';
import { useProfileStore } from '../../store/useProfileStore';
import { MusicSearchService } from '../../services/metadata/musicSearchService';
import { useArtistStore } from '../../store/useArtistStore';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const ARTWORK_SIZE = Math.min(SCREEN_WIDTH - 96, Math.max(190, SCREEN_HEIGHT * 0.3));
const LYRICS_WINDOW_HEIGHT = Math.min(200, Math.max(130, SCREEN_HEIGHT * 0.2));

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

interface LyricLine {
  id: number;
  time: number; // in seconds; >= 0 for synced, -1 if plain
  text: string;
}

const isCreditOrMetaLine = (rawText: string): boolean => {
  const text = rawText.trim();
  if (!text) return true;

  // Tag lines e.g. [ar:...], [by:...], [ti:...], [al:...], [offset:...], [length:...]
  if (/^\[(ar|ti|al|by|au|length|offset|re|ve):.*\]$/i.test(text)) return true;
  if (/^(ar|ti|al|by|au|length|offset|re|ve):/i.test(text)) return true;

  // Credit & metadata keywords at line start
  const junkPattern = /^(by\s+|lyrics?(\s+by|\s+ke|\s+dari)?[\s:]|synced?(\s+by|\s+ke|\s+dari)?[\s:]|written\s+(by|ke|dari)?[\s:]|composed?(\s+by|\s+ke|\s+dari)?[\s:]|arranger?[\s:]|arr\.\s*|producer?[\s:]|produced\s+(by)?[\s:]|translated\s+(by)?[\s:]|transcribed\s+(by)?[\s:]|encoded\s+(by)?[\s:]|created\s+(by)?[\s:]|source[\s:]|author[\s:]|artist[\s:]|album[\s:]|title[\s:]|karaoke\s+by|lrc\s+by|edit\s+(by)?[\s:]|uploaded\s+(by)?[\s:]|editor[\s:]|provided\s+by|qq[\s:]|ig[\s:@]|instagram[\s:@]|tiktok[\s:@]|youtube[\s:@])/i;

  if (junkPattern.test(text)) return true;

  // Standalone "by <name>" or "by"
  if (/^by\b/i.test(text)) return true;
  if (/^--+.*--+$/.test(text)) return true;
  if (/^\[\s*\]$/.test(text)) return true;

  return false;
};

const parseLRC = (lrcString: string): LyricLine[] => {
  if (!lrcString) return [];
  const rawLines = lrcString.split('\n');
  const syncedList: LyricLine[] = [];
  const plainList: LyricLine[] = [];
  const timeRegex = /\[(\d{2}):(\d{2}(?:\.\d{2,3})?)\]/g;
  let offsetSeconds = 0;

  // Extract [offset: ms] if present
  for (const line of rawLines) {
    const offsetMatch = line.match(/\[offset:\s*([+-]?\d+)\]/i);
    if (offsetMatch) {
      const ms = parseInt(offsetMatch[1], 10);
      if (!isNaN(ms)) {
        offsetSeconds = ms / 1000;
      }
    }
  }

  rawLines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (isCreditOrMetaLine(trimmed)) return;

    const matches = [...trimmed.matchAll(timeRegex)];
    if (matches.length > 0) {
      const cleanText = trimmed.replace(timeRegex, '').trim();
      // Drop line if empty or if it contains junk credit
      if (cleanText && !isCreditOrMetaLine(cleanText)) {
        matches.forEach((m) => {
          const minutes = parseInt(m[1], 10);
          const seconds = parseFloat(m[2]);
          const adjustedTime = Math.max(0, minutes * 60 + seconds - offsetSeconds);
          syncedList.push({
            id: idx,
            time: adjustedTime,
            text: cleanText,
          });
        });
      }
    } else {
      if (!isCreditOrMetaLine(trimmed)) {
        plainList.push({ id: idx, time: -1, text: trimmed });
      }
    }
  });

  // If synced lyrics exist, strictly return synced lines sorted chronologically
  if (syncedList.length > 0) {
    return syncedList.sort((a, b) => a.time - b.time);
  }

  // Otherwise return cleaned plain lines
  return plainList;
};

export const NowPlayingModal: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    repeatMode,
    isNowPlayingModalVisible,
    isLiked,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
    toggleRepeat,
    toggleLikeCurrentTrack,
    closeNowPlaying,
  } = usePlayerStore();

  const { position, duration } = usePlaybackPosition();

  const { openArtist } = useArtistStore();
  const { refreshProfileSongs } = useProfileStore();

  const [optimisticSeekPos, setOptimisticSeekPos] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [scrubPosition, setScrubPosition] = useState<number>(0);
  const scrubPositionRef = useRef<number>(0);
  const durationRef = useRef<number>(duration);
  durationRef.current = duration;
  const sliderWidthRef = useRef<number>(SCREEN_WIDTH - 48);
  const sliderLayoutXRef = useRef<number>(24);
  const [lyrics, setLyrics] = useState<string>('');
  const [isLoadingLyrics, setIsLoadingLyrics] = useState<boolean>(false);
  const [isUserDraggingLyrics, setIsUserDraggingLyrics] = useState<boolean>(false);
  const [isTrackMenuVisible, setIsTrackMenuVisible] = useState<boolean>(false);
  const [imageFailed, setImageFailed] = useState<boolean>(false);

  useEffect(() => {
    setImageFailed(false);
    setOptimisticSeekPos(null);
  }, [currentTrack?.id]);

  const resolvedNowPlayingArtwork = React.useMemo(() => {
    if (!imageFailed && currentTrack?.artwork && !currentTrack.artwork.includes('photo-1511671782779-c97d3d27a1d4')) {
      return currentTrack.artwork;
    }
    if (currentTrack?.id?.startsWith('yt_')) {
      return `https://i.ytimg.com/vi/${currentTrack.id.replace('yt_', '')}/hqdefault.jpg`;
    }
    return !imageFailed && currentTrack?.artwork
      ? currentTrack.artwork
      : 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=800&q=80';
  }, [currentTrack?.artwork, currentTrack?.id, imageFailed]);

  const seekTimeoutRef = useRef<any>(null);
  const lyricsScrollRef = useRef<any>(null);
  const dragTimerRef = useRef<any>(null);
  const panY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isNowPlayingModalVisible) {
      panY.setValue(0);
    }
  }, [isNowPlayingModalVisible]);

  // Seamless swipe-down gesture without stealing button taps
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return gestureState.dy > 12 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx) * 1.5;
      },
      onMoveShouldSetPanResponderCapture: () => false,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) {
          panY.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        // Dismiss if dragged down past 80px or fast downward swipe
        if (gestureState.dy > 80 || gestureState.vy > 0.45) {
          Animated.timing(panY, {
            toValue: SCREEN_HEIGHT,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            closeNowPlaying();
            panY.setValue(0);
          });
        } else {
          Animated.spring(panY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(panY, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  useEffect(() => {
    return () => {
      if (seekTimeoutRef.current) clearTimeout(seekTimeoutRef.current);
      if (dragTimerRef.current) clearTimeout(dragTimerRef.current);
    };
  }, []);

  // Fetch real synced lyrics whenever the track changes (pass duration for perfect matching)
  useEffect(() => {
    if (currentTrack) {
      setIsLoadingLyrics(true);
      setLyrics('');
      MusicSearchService.getLyrics(currentTrack.title, currentTrack.artist, currentTrack.duration)
        .then((res) => {
          setLyrics(res.lyrics || '');
        })
        .catch(() => setLyrics(''))
        .finally(() => setIsLoadingLyrics(false));
    }
  }, [currentTrack?.id]);

  const currentDisplayPos = isScrubbing
    ? scrubPosition
    : optimisticSeekPos !== null
    ? optimisticSeekPos
    : position;
  const progressPercent = duration > 0 ? Math.min((currentDisplayPos / duration) * 100, 100) : 0;

  const calculateScrubPosition = (pageX: number) => {
    const startX = sliderLayoutXRef.current;
    const width = sliderWidthRef.current || (SCREEN_WIDTH - 48);
    const relX = pageX - startX;
    const ratio = Math.max(0, Math.min(relX / width, 1));
    const targetSeconds = ratio * (durationRef.current || 1);
    return targetSeconds;
  };

  const sliderPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderGrant: (evt) => {
        setIsScrubbing(true);
        if (seekTimeoutRef.current) clearTimeout(seekTimeoutRef.current);
        const targetSeconds = calculateScrubPosition(evt.nativeEvent.pageX);
        scrubPositionRef.current = targetSeconds;
        setScrubPosition(targetSeconds);
      },
      onPanResponderMove: (evt) => {
        const targetSeconds = calculateScrubPosition(evt.nativeEvent.pageX);
        scrubPositionRef.current = targetSeconds;
        setScrubPosition(targetSeconds);
      },
      onPanResponderRelease: async (evt) => {
        const targetSeconds = calculateScrubPosition(evt.nativeEvent.pageX);
        scrubPositionRef.current = targetSeconds;
        setOptimisticSeekPos(targetSeconds);
        setIsScrubbing(false);
        try {
          await seekTo(targetSeconds);
        } catch {}
        if (seekTimeoutRef.current) clearTimeout(seekTimeoutRef.current);
        seekTimeoutRef.current = setTimeout(() => {
          setOptimisticSeekPos(null);
        }, 800);
      },
      onPanResponderTerminate: () => {
        setIsScrubbing(false);
      },
    })
  ).current;

  const handleSliderLayout = (e: any) => {
    const { width } = e.nativeEvent.layout;
    if (width > 0) {
      sliderWidthRef.current = width;
      sliderLayoutXRef.current = (SCREEN_WIDTH - width) / 2;
    }
  };

  const parsedLyrics = React.useMemo(() => parseLRC(lyrics), [lyrics]);
  const isLrcSynced = parsedLyrics.some((l) => l.time >= 0);

  // Determine active line index based on current playback timestamp with +0.28s lead compensation
  let activeLineIndex = -1;
  if (isLrcSynced && parsedLyrics.length > 0) {
    const effectiveTime = currentDisplayPos + 0.28;
    for (let i = 0; i < parsedLyrics.length; i++) {
      if (parsedLyrics[i].time <= effectiveTime) {
        activeLineIndex = i;
      } else {
        break;
      }
    }
  }

  // Smooth auto-scroll lyrics so active line stays centered in the compact card
  useEffect(() => {
    if (activeLineIndex >= 0 && !isUserDraggingLyrics && lyricsScrollRef.current) {
      // 46px per line, card height 280px -> target center offset is (index * 46 - 110)
      const targetY = Math.max(0, activeLineIndex * 46 - 110);
      lyricsScrollRef.current.scrollTo({ y: targetY, animated: true });
    }
  }, [activeLineIndex, isUserDraggingLyrics]);

  if (!currentTrack) return null;



  const handleLyricLinePress = (line: LyricLine) => {
    if (line.time >= 0) {
      setOptimisticSeekPos(line.time);
      if (seekTimeoutRef.current) clearTimeout(seekTimeoutRef.current);
      seekTo(line.time);
      seekTimeoutRef.current = setTimeout(() => {
        setOptimisticSeekPos(null);
      }, 800);
    }
  };

  const handleLyricsScrollBegin = () => {
    setIsUserDraggingLyrics(true);
    if (dragTimerRef.current) clearTimeout(dragTimerRef.current);
  };

  const handleLyricsScrollEnd = () => {
    // Resume auto-scroll tracking after 2.5 seconds of user inactivity
    if (dragTimerRef.current) clearTimeout(dragTimerRef.current);
    dragTimerRef.current = setTimeout(() => {
      setIsUserDraggingLyrics(false);
    }, 2500);
  };

  if (!isNowPlayingModalVisible) return null;

  return (
    <Modal
      visible={isNowPlayingModalVisible}
      animationType="slide"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={closeNowPlaying}
    >
      <Animated.View
        style={[
          styles.modalRoot,
          {
            transform: [{ translateY: panY }],
          },
        ]}
        {...panResponder.panHandlers}
      >
        <LinearGradient
          colors={GRADIENTS.velvetAura.colors as any}
          locations={GRADIENTS.velvetAura.locations as any}
          start={GRADIENTS.velvetAura.start}
          end={GRADIENTS.velvetAura.end}
          style={styles.container}
        >
          {/* Header Bar */}
          <View style={styles.header}>
            <TouchableOpacity
              activeOpacity={0.6}
              onPress={closeNowPlaying}
              hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
              style={styles.headerBtn}
            >
              <ChevronDown size={28} color={PALETTE.textPrimary} />
            </TouchableOpacity>

            <View style={styles.headerTitleContainer}>
              <Text style={styles.headerSubtitle}>MEMUTAR SEKARANG</Text>
              <Text numberOfLines={1} style={styles.headerAlbum}>
                {currentTrack.album || currentTrack.artist}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.6}
              onPress={() => setIsTrackMenuVisible(true)}
              hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
              style={styles.headerBtn}
            >
              <MoreVertical
                size={24}
                color={PALETTE.textPrimary}
              />
            </TouchableOpacity>
          </View>

          {/* Main Player Body (No outer ScrollView, 100% immediate gesture tracking) */}
          <View style={styles.playerBody}>
            {/* Album Artwork with Glow Shadow */}
            <View style={styles.artworkContainer}>
              <View style={styles.artworkShadowGlow}>
                <Image
                  source={{
                    uri: resolvedNowPlayingArtwork,
                    cache: 'force-cache',
                  }}
                  style={styles.artworkImage}
                  onError={() => setImageFailed(true)}
                />
              </View>
            </View>

            {/* Track Title and Artist */}
            <View style={styles.trackInfoSection}>
              <View style={styles.titleWrapper}>
                <Text numberOfLines={1} style={styles.trackTitle}>
                  {currentTrack.title}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    closeNowPlaying();
                    openArtist(currentTrack.artist);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.artistPressable}
                >
                  <Text numberOfLines={1} style={styles.trackArtist}>
                    {currentTrack.artist}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

          {/* Gradient Progress Slider with Smooth Drag Scrubbing */}
          <View style={styles.progressSection}>
            <View
              onLayout={handleSliderLayout}
              {...sliderPanResponder.panHandlers}
              style={styles.sliderTouchTarget}
            >
              <View style={styles.trackBackground}>
                <LinearGradient
                  colors={[PALETTE.sliderStart, PALETTE.sliderEnd]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[styles.trackFill, { width: `${progressPercent}%` }]}
                />
                <View
                  style={[
                    styles.sliderThumb,
                    isScrubbing && styles.sliderThumbActive,
                    { left: `${Math.max(0, Math.min(progressPercent - 2, 97))}%` },
                  ]}
                />
              </View>
            </View>

            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatTime(currentDisplayPos)}</Text>
              <Text style={styles.timeText}>{formatTime(duration)}</Text>
            </View>
          </View>

          {/* Playback Controls Deck */}
          <View style={styles.controlsDeck}>
            <TactileButton style={styles.deckAuxBtn}>
              <Shuffle size={22} color={PALETTE.textMuted} />
            </TactileButton>

            <TactileButton onPress={skipPrevious} style={styles.deckSkipBtn}>
              <SkipBack size={28} color={PALETTE.textPrimary} fill={PALETTE.textPrimary} />
            </TactileButton>

            <TactileButton onPress={togglePlayPause}>
              <LinearGradient
                colors={GRADIENTS.primaryGlow.colors as any}
                start={GRADIENTS.primaryGlow.start}
                end={GRADIENTS.primaryGlow.end}
                style={styles.mainPlayBtn}
              >
                {isPlaying ? (
                  <Pause size={32} color="#FFFFFF" fill="#FFFFFF" />
                ) : (
                  <Play size={32} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
                )}
              </LinearGradient>
            </TactileButton>

            <TactileButton onPress={skipNext} style={styles.deckSkipBtn}>
              <SkipForward size={28} color={PALETTE.textPrimary} fill={PALETTE.textPrimary} />
            </TactileButton>

            <TactileButton onPress={toggleRepeat} style={styles.deckAuxBtn}>
              {repeatMode === 'track' ? (
                <Repeat1 size={22} color={PALETTE.softHighlight} />
              ) : (
                <Repeat
                  size={22}
                  color={repeatMode === 'queue' ? PALETTE.softHighlight : PALETTE.textMuted}
                />
              )}
            </TactileButton>
          </View>

          {/* SPOTIFY-STYLE COMPACT KARAOKE LYRICS CARD */}
          <View style={styles.lyricsCardContainer}>
            {/* Header of lyrics card: Pure text without icons or badges */}
            <View style={styles.lyricsCardHeader}>
              <Text style={styles.lyricsTitleText}>Lirik Lagu</Text>
            </View>

            {/* Compact Lyrics Window with Top & Bottom Fade Mask */}
            <View style={styles.lyricsWindow}>
              {isLoadingLyrics ? (
                <View style={styles.lyricsCenterNotice}>
                  <ActivityIndicator size="small" color={PALETTE.primary} />
                  <Text style={styles.lyricsNoticeText}>Memuat lirik karaoke...</Text>
                </View>
              ) : parsedLyrics.length > 0 ? (
                <View style={styles.lyricsViewport}>
                  <ScrollView
                    ref={lyricsScrollRef}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.lyricsScrollContent}
                    onScrollBeginDrag={handleLyricsScrollBegin}
                    onScrollEndDrag={handleLyricsScrollEnd}
                    onMomentumScrollEnd={handleLyricsScrollEnd}
                    nestedScrollEnabled={true}
                  >
                    {/* Top breathing room so line 1 can center */}
                    <View style={{ height: 40 }} />

                    {parsedLyrics.map((line, idx) => {
                      const isActive = activeLineIndex === idx;
                      return (
                        <TouchableOpacity
                          key={`${line.id}_${idx}`}
                          activeOpacity={0.7}
                          onPress={() => handleLyricLinePress(line)}
                          style={[
                            styles.lyricLineButton,
                            isActive && styles.lyricLineButtonActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.lyricText,
                              isActive && styles.lyricTextActive,
                            ]}
                          >
                            {line.text}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}

                    {/* Bottom breathing room so last line can center */}
                    <View style={{ height: 80 }} />
                  </ScrollView>

                  {/* Top Fade Gradient Mask: Text fades out smoothly as it scrolls up */}
                  <LinearGradient
                    colors={['#130D24', 'rgba(19, 13, 36, 0.75)', 'transparent']}
                    style={styles.topVignette}
                    pointerEvents="none"
                  />

                  {/* Bottom Fade Gradient Mask: Text fades in smoothly from bottom */}
                  <LinearGradient
                    colors={['transparent', 'rgba(19, 13, 36, 0.75)', '#130D24']}
                    style={styles.bottomVignette}
                    pointerEvents="none"
                  />
                </View>
              ) : (
                <View style={styles.lyricsCenterNotice}>
                  <Text style={styles.lyricsNoticeTitle}>Lirik Belum Tersedia</Text>
                  <Text style={styles.lyricsNoticeText}>
                    Lirik lagu ini belum tersedia di database publik.
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </LinearGradient>
      </Animated.View>

      {/* 3-Dots Smooth Bottom Sheet Modal (asOverlay prevents Android nested dialog touch blocking) */}
      {currentTrack && (
        <TrackMenuModal
          track={currentTrack}
          visible={isTrackMenuVisible}
          onClose={() => {
            setIsTrackMenuVisible(false);
            refreshProfileSongs();
          }}
          asOverlay={true}
        />
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: '#09080D',
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 6 : 46,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
    zIndex: 20,
    elevation: 20,
  },
  headerBtn: {
    padding: 8,
    zIndex: 21,
    elevation: 21,
  },
  headerTitleContainer: {
    alignItems: 'center',
    maxWidth: SCREEN_WIDTH - 140,
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: PALETTE.softHighlight,
    letterSpacing: 1.2,
  },
  headerAlbum: {
    fontSize: 13,
    color: PALETTE.textPrimary,
    fontWeight: '600',
    marginTop: 2,
  },
  playerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
  },
  artworkContainer: {
    marginTop: 6,
    marginBottom: 12,
    alignItems: 'center',
  },
  artworkShadowGlow: {
    width: ARTWORK_SIZE,
    height: ARTWORK_SIZE,
    borderRadius: 22,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 16,
    backgroundColor: '#1E1B2E',
  },
  artworkImage: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  trackInfoSection: {
    width: '100%',
    paddingHorizontal: 28,
    marginBottom: 16,
  },
  titleWrapper: {
    alignItems: 'flex-start',
  },
  trackTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.4,
  },
  artistPressable: {
    paddingVertical: 2,
  },
  trackArtist: {
    fontSize: 15,
    color: PALETTE.softHighlight,
    marginTop: 2,
    fontWeight: '600',
  },
  progressSection: {
    width: '100%',
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  sliderTouchTarget: {
    paddingVertical: 14,
  },
  trackBackground: {
    height: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 3,
    position: 'relative',
    overflow: 'visible',
  },
  trackFill: {
    height: '100%',
    borderRadius: 3,
  },
  sliderThumb: {
    position: 'absolute',
    top: -5.5,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  sliderThumbActive: {
    transform: [{ scale: 1.45 }],
    backgroundColor: '#FFFFFF',
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 8,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: {
    fontSize: 12,
    color: PALETTE.textMuted,
    fontVariant: ['tabular-nums'],
  },
  controlsDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  deckAuxBtn: {
    padding: 12,
  },
  deckSkipBtn: {
    padding: 10,
  },
  mainPlayBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 8,
  },
  lyricsCardContainer: {
    width: SCREEN_WIDTH - 32,
    backgroundColor: '#130D24',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  lyricsCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  lyricsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lyricsTitleText: {
    fontSize: 14,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.2,
  },
  syncedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  livePulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  syncedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: PALETTE.softHighlight,
    letterSpacing: 0.5,
  },
  lyricsWindow: {
    height: LYRICS_WINDOW_HEIGHT,
    position: 'relative',
  },
  lyricsViewport: {
    flex: 1,
    position: 'relative',
  },
  lyricsScrollContent: {
    paddingHorizontal: 20,
  },
  lyricLineButton: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    marginVertical: 1,
  },
  lyricLineButtonActive: {
    backgroundColor: 'rgba(124, 58, 237, 0.18)',
  },
  lyricText: {
    fontSize: 15,
    lineHeight: 24,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.35)',
  },
  lyricTextActive: {
    fontSize: 18,
    lineHeight: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(167, 139, 250, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  topVignette: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 48,
    zIndex: 10,
  },
  bottomVignette: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 52,
    zIndex: 10,
  },
  lyricsCenterNotice: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  lyricsNoticeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  lyricsNoticeText: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
});
