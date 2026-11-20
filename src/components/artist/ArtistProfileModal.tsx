import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  ChevronLeft,
  Play,
  CheckCircle2,
  Music,
  Disc,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useArtistStore } from '../../store/useArtistStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useProfileStore } from '../../store/useProfileStore';
import {
  MusicSearchService,
  AlbumItem,
} from '../../services/metadata/musicSearchService';
import { Track } from '../../types/music';
import { PALETTE, GRADIENTS } from '../../theme/colors';
import { TrackListItem } from '../player/TrackListItem';
import { TrackMenuModal } from '../player/TrackMenuModal';
import { FloatingMiniPlayer } from '../player/FloatingMiniPlayer';
import { PlayerManager } from '../../services/audio/playerManager';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const isArtistMatchClient = (songArtist: string, targetArtist: string): boolean => {
  if (!songArtist || !targetArtist) return true;
  const s = songArtist.toLowerCase().trim();
  const t = targetArtist.toLowerCase().trim();
  if (s === t) return true;
  if (t === 'cas' || t === 'cigarettes after sex') {
    return s.includes('cigarettes after sex') || s === 'cas' || /\bcas\b/i.test(s);
  }
  if (t === 'the weeknd' || t === 'weeknd') {
    return s.includes('weeknd');
  }
  if (t.length <= 3) {
    try {
      return new RegExp(`\\b${t}\\b`, 'i').test(s);
    } catch {
      return s === t;
    }
  }
  return s.includes(t) || t.includes(s);
};

export const ArtistProfileModal: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { isOpen, artistName, artistId, closeArtist } = useArtistStore();
  const { currentTrack, isPlaying, playTrack } = usePlayerStore();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [artistDetails, setArtistDetails] = useState<{
    id: string;
    name: string;
    artwork: string;
    tracks: Track[];
    albums: AlbumItem[];
  } | null>(null);

  // Album detail view inside artist profile
  const [selectedAlbum, setSelectedAlbum] = useState<{
    id: string;
    title: string;
    artist: string;
    artwork: string;
    year: string;
    tracks: Track[];
  } | null>(null);
  const [isLoadingAlbum, setIsLoadingAlbum] = useState<boolean>(false);

  // Selected track for more options menu
  const [selectedMenuTrack, setSelectedMenuTrack] = useState<Track | null>(null);
  const { refreshProfileSongs } = useProfileStore();

  useEffect(() => {
    if (isOpen && artistName) {
      loadArtistData(artistName, artistId || undefined);
    } else {
      setArtistDetails(null);
      setSelectedAlbum(null);
    }
  }, [isOpen, artistName, artistId]);

  const loadArtistData = async (name: string, id?: string) => {
    setIsLoading(true);
    setSelectedAlbum(null);
    try {
      const data = await MusicSearchService.getArtistDetails(id, name);
      if (data && data.tracks && data.tracks.length > 0) {
        const canonicalName = data.name || name;
        const matchedTracks = data.tracks.filter((t) => isArtistMatchClient(t.artist, canonicalName));
        setArtistDetails({
          id: data.id,
          name: canonicalName,
          artwork:
            data.artwork ||
            'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&q=80',
          tracks: matchedTracks,
          albums: (data.albums || []).filter((a) => isArtistMatchClient(a.artist, canonicalName)),
        });
        if (matchedTracks.length > 0) {
          PlayerManager.prewarmTracks(matchedTracks);
        }
      } else {
        // Fallback: search tracks for this artist
        const searchRes = await MusicSearchService.searchWithAlbums(name);
        const matchedTracks = searchRes.tracks.filter((t) => isArtistMatchClient(t.artist, name));
        setArtistDetails({
          id: id || `art_${encodeURIComponent(name)}`,
          name: name,
          artwork:
            (searchRes.artists && searchRes.artists[0]?.artwork) ||
            'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&q=80',
          tracks: matchedTracks,
          albums: searchRes.albums.filter((a) => isArtistMatchClient(a.artist, name)),
        });
        if (matchedTracks.length > 0) {
          PlayerManager.prewarmTracks(matchedTracks);
        }
      }
    } catch (e) {
      console.warn('[ArtistProfileModal] Failed to load artist:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectAlbum = async (album: AlbumItem) => {
    setIsLoadingAlbum(true);
    try {
      const albumData = await MusicSearchService.getAlbumTracks(album.id, album.title, album.artist);
      if (albumData && albumData.tracks && albumData.tracks.length > 0) {
        setSelectedAlbum({
          id: album.id,
          title: albumData.title || album.title,
          artist: albumData.artist || album.artist,
          artwork: albumData.artwork || album.artwork,
          year: String(album.year || 'Album'),
          tracks: albumData.tracks,
        });
        PlayerManager.prewarmTracks(albumData.tracks);
      } else {
        const searchRes = await MusicSearchService.searchWithAlbums(`${album.title} ${album.artist}`);
        setSelectedAlbum({
          id: album.id,
          title: album.title,
          artist: album.artist,
          artwork: album.artwork,
          year: String(album.year || 'Album'),
          tracks: searchRes.tracks,
        });
      }
    } catch (e) {
      console.warn('[ArtistProfileModal] Failed to load album:', e);
    } finally {
      setIsLoadingAlbum(false);
    }
  };

  const handlePlayAll = () => {
    if (selectedAlbum && selectedAlbum.tracks.length > 0) {
      playTrack(selectedAlbum.tracks[0], selectedAlbum.tracks, 'album');
    } else if (artistDetails && artistDetails.tracks.length > 0) {
      playTrack(artistDetails.tracks[0], artistDetails.tracks, 'catalog');
    }
  };

  const handleBack = () => {
    if (selectedAlbum) {
      setSelectedAlbum(null);
    } else {
      closeArtist();
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      visible={isOpen}
      animationType="slide"
      transparent={false}
      statusBarTranslucent={true}
      onRequestClose={handleBack}
    >
      <View style={[styles.root, { paddingTop: insets.top || (Platform.OS === 'android' ? 36 : 44) }]}>
        <StatusBar style="light" />

        {/* Top Navigation Bar */}
        <View style={styles.topNav}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleBack}
            style={styles.backBtn}
          >
            <ChevronLeft size={24} color="#FFFFFF" />
            <Text style={styles.backBtnText}>
              {selectedAlbum ? `Kembali ke ${artistDetails?.name || 'Artis'}` : 'Kembali'}
            </Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={PALETTE.primary} />
            <Text style={styles.loadingText}>Memuat profil {artistName}...</Text>
          </View>
        ) : selectedAlbum ? (
          /* Album View inside Artist Profile */
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.albumHero}>
              <Image source={{ uri: selectedAlbum.artwork }} style={styles.albumCoverImage} />
              <Text numberOfLines={2} style={styles.albumTitleText}>
                {selectedAlbum.title}
              </Text>
              <Text style={styles.albumMetaText}>
                {selectedAlbum.artist} • {selectedAlbum.year}
              </Text>
              <Text style={styles.albumTrackCountText}>
                {selectedAlbum.tracks.length} Trek Lagu
              </Text>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handlePlayAll}
                style={styles.playAllBtn}
              >
                <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
                <Text style={styles.playAllBtnText}>Putar Semua</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.trackListContainer}>
              {selectedAlbum.tracks.map((item, index) => {
                const isActive = currentTrack?.id === item.id;
                return (
                  <View key={item.id} style={styles.trackRow}>
                    <Text style={styles.trackIndex}>{index + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <TrackListItem
                        track={item}
                        isActive={isActive}
                        isPlaying={isActive && isPlaying}
                        onPress={() => playTrack(item, selectedAlbum.tracks, 'album')}
                        onMorePress={(t) => setSelectedMenuTrack(t)}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        ) : artistDetails ? (
          /* Main Artist Profile View */
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Artist Visual Hero Header */}
            <View style={styles.artistHeroBanner}>
              <Image
                source={{ uri: artistDetails.artwork }}
                style={styles.artistHeroBannerImage}
              />
              <LinearGradient
                colors={['transparent', 'rgba(10, 6, 20, 0.7)', '#0A0614']}
                style={styles.artistHeroOverlay}
              >
                <View style={styles.verifiedRow}>
                  <CheckCircle2 size={16} color="#38BDF8" fill="#38BDF8" />
                  <Text style={styles.verifiedText}>Artis Terverifikasi</Text>
                </View>

                <Text numberOfLines={2} style={styles.artistHeroTitle}>
                  {artistDetails.name}
                </Text>

                <Text style={styles.artistHeroSub}>
                  {artistDetails.tracks.length} Lagu Populer • Jutaan Pendengar Bulanan
                </Text>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePlayAll}
                  style={styles.playAllBtn}
                >
                  <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
                  <Text style={styles.playAllBtnText}>Putar Semua</Text>
                </TouchableOpacity>
              </LinearGradient>
            </View>

            {/* Section: Lagu Populer */}
            <View style={styles.sectionHeaderRow}>
              <Music size={18} color={PALETTE.softHighlight} />
              <Text style={styles.sectionHeaderTitle}>Lagu Populer</Text>
            </View>

            <View style={styles.trackListContainer}>
              {artistDetails.tracks.map((item, index) => {
                const isActive = currentTrack?.id === item.id;
                return (
                  <View key={item.id} style={styles.trackRow}>
                    <Text style={styles.trackIndex}>{index + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <TrackListItem
                        track={item}
                        isActive={isActive}
                        isPlaying={isActive && isPlaying}
                        onPress={() => playTrack(item, artistDetails.tracks, 'catalog')}
                        onMorePress={(t) => setSelectedMenuTrack(t)}
                      />
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Section: Album & Diskografi */}
            {artistDetails.albums.length > 0 && (
              <View style={styles.albumSectionContainer}>
                <View style={styles.sectionHeaderRow}>
                  <Disc size={18} color={PALETTE.softHighlight} />
                  <Text style={styles.sectionHeaderTitle}>Album & Diskografi</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.albumsScroll}
                >
                  {artistDetails.albums.map((album) => (
                    <TouchableOpacity
                      key={album.id}
                      activeOpacity={0.8}
                      onPress={() => handleSelectAlbum(album)}
                      style={styles.albumCard}
                    >
                      <Image source={{ uri: album.artwork }} style={styles.albumCardImage} />
                      <Text numberOfLines={1} style={styles.albumCardTitle}>
                        {album.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.albumCardSubtitle}>
                        {album.year}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={{ height: 100 }} />
          </ScrollView>
        ) : (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Tidak dapat menemukan profil artis</Text>
          </View>
        )}

        {/* Floating Mini Player inside Artist Profile Modal so when user plays a song, the bottom music shape appears immediately */}
        <FloatingMiniPlayer bottomOffset={Math.max(insets.bottom, 16)} />

        {/* Track Menu Modal for 3-dots action on any song (asOverlay prevents Android nested dialog touch blocking) */}
        <TrackMenuModal
          track={selectedMenuTrack}
          visible={Boolean(selectedMenuTrack)}
          onClose={() => {
            setSelectedMenuTrack(null);
            refreshProfileSongs();
          }}
          asOverlay={true}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0614',
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    zIndex: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  backBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: PALETTE.textMuted,
    fontSize: 14,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  artistHeroBanner: {
    width: '100%',
    height: 300,
    position: 'relative',
    marginBottom: 16,
  },
  artistHeroBannerImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  artistHeroOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 40,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  verifiedText: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  artistHeroTitle: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  artistHeroSub: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 16,
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    backgroundColor: PALETTE.primary,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 24,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
  },
  playAllBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    marginTop: 16,
    marginBottom: 12,
  },
  sectionHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  trackListContainer: {
    paddingHorizontal: 12,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  trackIndex: {
    width: 28,
    textAlign: 'center',
    color: PALETTE.textMuted,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  albumSectionContainer: {
    marginTop: 16,
  },
  albumsScroll: {
    paddingHorizontal: 20,
    gap: 14,
    paddingBottom: 8,
  },
  albumCard: {
    width: 140,
  },
  albumCardImage: {
    width: 140,
    height: 140,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginBottom: 8,
  },
  albumCardTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  albumCardSubtitle: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  // Album Detail in Artist
  albumHero: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  albumCoverImage: {
    width: 200,
    height: 200,
    borderRadius: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
  },
  albumTitleText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  albumMetaText: {
    color: PALETTE.softHighlight,
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  albumTrackCountText: {
    color: PALETTE.textMuted,
    fontSize: 13,
    marginBottom: 16,
  },
});
