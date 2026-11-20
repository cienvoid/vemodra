import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Easing,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { RotateCw } from 'lucide-react-native';
import { GradientBackground } from '../components/common/GradientBackground';
import { GreetingHeader } from '../components/home/GreetingHeader';
import { QuickAccessGrid } from '../components/home/QuickAccessGrid';
import { PlaybackHistoryModal } from '../components/home/PlaybackHistoryModal';
import { TrackListItem } from '../components/player/TrackListItem';
import { TrackListSkeleton } from '../components/common/SkeletonLoader';
import { TrackMenuModal } from '../components/player/TrackMenuModal';
import { useProfileStore } from '../store/useProfileStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { PlayerManager } from '../services/audio/playerManager';
import { MusicSearchService } from '../services/metadata/musicSearchService';
import { Track } from '../types/music';
import { PALETTE } from '../theme/colors';

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { displayName, photoUri, stats, refreshStats, refreshProfileSongs } = useProfileStore();
  const { currentTrack, isPlaying, playTrack } = usePlayerStore();
  const { refreshLibrary } = useLibraryStore();

  const [recommendedTracks, setRecommendedTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMenuTrack, setSelectedMenuTrack] = useState<Track | null>(null);
  const [isHistoryModalVisible, setIsHistoryModalVisible] = useState(false);

  // Rotation animation for refresh button
  const spinAnim = useRef(new Animated.Value(0)).current;

  const fetchRecommendations = async () => {
    try {
      setIsLoading(true);

      // Trigger spin animation
      spinAnim.setValue(0);
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 800,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();

      const tracks = await MusicSearchService.getTrendingTracks();
      setRecommendedTracks(tracks);

      // Prewarm trending tracks so tapping any of them starts playback instantly
      if (tracks && tracks.length > 0) {
        PlayerManager.prewarmTracks(tracks);
      }
    } catch (err) {
      console.warn('Failed to load recommended songs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <GradientBackground preset="midnightFade">
      {/* Fixed Top Bar: Profile Avatar (Left) & Playback History (Right) */}
      <GreetingHeader
        photoUri={photoUri}
        onProfilePress={() => navigation.navigate('Profil')}
        onHistoryPress={() => setIsHistoryModalVisible(true)}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Quick Access Grid: Only Lagu Favorit & Playlist Lagu */}
        <QuickAccessGrid
          likedCount={stats.likedCount}
          playlistCount={stats.playlistCount}
          onLikedPress={() => navigation.navigate('Koleksi', { initialTab: 'liked' })}
          onPlaylistsPress={() => navigation.navigate('Koleksi', { initialTab: 'playlists' })}
        />

        {/* Section: Rekomendasi Lagu with Pure Icon Refresh Button */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Rekomendasi Lagu
          </Text>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={fetchRecommendations}
            style={styles.refreshIconBtn}
          >
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <RotateCw size={18} color={PALETTE.softHighlight} />
            </Animated.View>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <TrackListSkeleton />
        ) : (
          <View style={styles.trackListContainer}>
            {recommendedTracks.map((track) => {
              const isActive = currentTrack?.id === track.id;
              return (
                <TrackListItem
                  key={track.id}
                  track={track}
                  isActive={isActive}
                  isPlaying={isActive && isPlaying}
                  onPress={() => playTrack(track, recommendedTracks, 'catalog')}
                  onMorePress={(t) => setSelectedMenuTrack(t)}
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Playback History Modal */}
      <PlaybackHistoryModal
        visible={isHistoryModalVisible}
        onClose={() => setIsHistoryModalVisible(false)}
        onMorePress={(t) => setSelectedMenuTrack(t)}
      />

      {/* 3-Dots Action Sheet Modal */}
      <TrackMenuModal
        track={selectedMenuTrack}
        visible={Boolean(selectedMenuTrack)}
        onClose={() => {
          setSelectedMenuTrack(null);
          refreshProfileSongs();
        }}
      />
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 120,
    paddingTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 6,
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.3,
  },
  refreshIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(124, 58, 237, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
  },
  trackListContainer: {
    paddingHorizontal: 12,
  },
});
