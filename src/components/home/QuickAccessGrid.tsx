import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Heart, ListMusic } from 'lucide-react-native';
import { GlassCard } from '../common/GlassCard';
import { PALETTE } from '../../theme/colors';

interface QuickAccessGridProps {
  likedCount: number;
  playlistCount: number;
  onLikedPress: () => void;
  onPlaylistsPress: () => void;
}

export const QuickAccessGrid: React.FC<QuickAccessGridProps> = ({
  likedCount,
  playlistCount,
  onLikedPress,
  onPlaylistsPress,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.grid}>
        {/* Liked Songs Button */}
        <View style={styles.gridCol}>
          <GlassCard onPress={onLikedPress} style={styles.card}>
            <View style={styles.cardContent}>
              <View style={[styles.iconWrapper, { backgroundColor: 'rgba(239, 68, 68, 0.2)' }]}>
                <Heart size={22} color="#EF4444" fill="#EF4444" />
              </View>
              <View style={styles.cardTextWrapper}>
                <Text style={styles.cardTitle}>Lagu Favorit</Text>
                <Text style={styles.cardCount}>
                  {likedCount} Lagu
                </Text>
              </View>
            </View>
          </GlassCard>
        </View>

        {/* Playlist Lagu Button */}
        <View style={styles.gridCol}>
          <GlassCard onPress={onPlaylistsPress} style={styles.card}>
            <View style={styles.cardContent}>
              <View
                style={[
                  styles.iconWrapper,
                  {
                    backgroundColor: 'rgba(124, 58, 237, 0.25)',
                  },
                ]}
              >
                <ListMusic size={22} color={PALETTE.softHighlight} />
              </View>
              <View style={styles.cardTextWrapper}>
                <Text style={styles.cardTitle}>Playlist Lagu</Text>
                <Text style={styles.cardCount}>
                  {playlistCount} Playlist
                </Text>
              </View>
            </View>
          </GlassCard>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    marginTop: 4,
    marginBottom: 16,
  },
  grid: {
    flexDirection: 'row',
    gap: 12,
  },
  gridCol: {
    flex: 1,
  },
  card: {
    padding: 14,
    borderRadius: 16,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardTextWrapper: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  cardCount: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
});
