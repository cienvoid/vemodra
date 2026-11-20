import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { History, ChevronLeft, Trash2, Clock } from 'lucide-react-native';
import { Track } from '../../types/music';
import { DatabaseService } from '../../services/storage/database';
import { TrackListItem } from '../player/TrackListItem';
import { GradientBackground } from '../common/GradientBackground';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useProfileStore } from '../../store/useProfileStore';
import { PALETTE } from '../../theme/colors';

interface PlaybackHistoryModalProps {
  visible: boolean;
  onClose: () => void;
  onMorePress: (track: Track) => void;
}

export const PlaybackHistoryModal: React.FC<PlaybackHistoryModalProps> = ({
  visible,
  onClose,
  onMorePress,
}) => {
  const [historyTracks, setHistoryTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 20
  );

  const { currentTrack, isPlaying, playTrack } = usePlayerStore();
  const { refreshStats } = useProfileStore();

  const loadHistory = async () => {
    try {
      setIsLoading(true);
      const tracks = await DatabaseService.getPlaybackHistory(50);
      setHistoryTracks(tracks);
    } catch (err) {
      console.warn('Failed to load playback history:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      loadHistory();
    }
  }, [visible]);

  const handleClearHistory = () => {
    Alert.alert(
      'Hapus Riwayat',
      'Apakah Anda yakin ingin menghapus semua riwayat pemutaran musik?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            await DatabaseService.clearHistory();
            setHistoryTracks([]);
            await refreshStats();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        <GradientBackground preset="midnightFade">
          {/* Full Screen Header */}
          <View style={[styles.header, { paddingTop: topInset + 4 }]}>
            <View style={styles.headerLeft}>
              <TouchableOpacity
                onPress={onClose}
                style={styles.backBtn}
                activeOpacity={0.7}
                accessibilityLabel="Kembali"
              >
                <ChevronLeft size={22} color={PALETTE.textPrimary} />
              </TouchableOpacity>
              <View style={styles.titleGroup}>
                <Text style={styles.title}>Riwayat Pemutaran</Text>
                {historyTracks.length > 0 && (
                  <View style={styles.countBadge}>
                    <Text style={styles.countText}>{historyTracks.length}</Text>
                  </View>
                )}
              </View>
            </View>

            {historyTracks.length > 0 && (
              <TouchableOpacity
                onPress={handleClearHistory}
                style={styles.clearBtn}
                activeOpacity={0.7}
                accessibilityLabel="Hapus Riwayat"
              >
                <Trash2 size={16} color="#F87171" />
              </TouchableOpacity>
            )}
          </View>

          {/* Body Content */}
          {isLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={PALETTE.primary} />
            </View>
          ) : historyTracks.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Clock size={44} color={PALETTE.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>Belum Ada Riwayat</Text>
              <Text style={styles.emptySubtitle}>
                Lagu-lagu yang Anda dengarkan akan otomatis tercatat di sini.
              </Text>
            </View>
          ) : (
            <FlatList
              data={historyTracks}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isActive = currentTrack?.id === item.id || currentTrack?.title === item.title;
                return (
                  <TrackListItem
                    track={item}
                    isActive={isActive}
                    isPlaying={isActive && isPlaying}
                    onPress={() => playTrack(item, historyTracks, 'catalog')}
                    onMorePress={() => onMorePress(item)}
                  />
                );
              }}
            />
          )}
        </GradientBackground>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: PALETTE.base,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.3,
  },
  countBadge: {
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.3)',
  },
  countText: {
    color: PALETTE.softHighlight,
    fontSize: 11,
    fontWeight: '700',
  },
  clearBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 120,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: PALETTE.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: PALETTE.surfaceBorder,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: PALETTE.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
});
