import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { Music, MoreVertical } from 'lucide-react-native';
import { Track } from '../../types/music';
import { PALETTE } from '../../theme/colors';
import { TactileButton } from '../common/TactileButton';
import { PlayerManager } from '../../services/audio/playerManager';

interface TrackListItemProps {
  track: Track;
  isActive?: boolean;
  isPlaying?: boolean;
  onPress: () => void;
  onMorePress?: (track: Track) => void;
  onLikePress?: () => void;
  isLiked?: boolean;
}

const formatDuration = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

export const TrackListItem: React.FC<TrackListItemProps> = React.memo(({
  track,
  isActive = false,
  isPlaying = false,
  onPress,
  onMorePress,
  onLikePress,
}) => {
  const [imageFailed, setImageFailed] = React.useState(false);

  // Smart bulletproof artwork fallback:
  // 1. Genuine track artwork if present and not outdated generic stock
  // 2. YouTube high-quality video thumbnail if yt_ track
  // 3. Fallback placeholder icon
  const resolvedArtwork = React.useMemo(() => {
    if (!imageFailed && track.artwork && !track.artwork.includes('photo-1511671782779-c97d3d27a1d4')) {
      return track.artwork;
    }
    if (track.id?.startsWith('yt_')) {
      return `https://i.ytimg.com/vi/${track.id.replace('yt_', '')}/hqdefault.jpg`;
    }
    return !imageFailed ? track.artwork : undefined;
  }, [track.artwork, track.id, imageFailed]);

  const handleMore = () => {
    if (onMorePress) {
      onMorePress(track);
    } else if (onLikePress) {
      onLikePress();
    }
  };

  return (
    <View
      style={[
        styles.container,
        isActive && styles.activeContainer,
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.7}
        onPressIn={() => PlayerManager.prewarmTrack(track)}
        onPress={onPress}
        style={styles.trackMainTouch}
      >
        {/* Cover Artwork */}
        <View style={styles.imageWrapper}>
          {resolvedArtwork ? (
            <Image
              source={{ uri: resolvedArtwork, cache: 'force-cache' }}
              style={styles.artwork}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={styles.placeholderArtwork}>
              <Music size={20} color={PALETTE.softHighlight} />
            </View>
          )}
        </View>

        {/* Track Info */}
        <View style={styles.infoWrapper}>
          <Text
            numberOfLines={1}
            style={[
              styles.title,
              isActive && styles.activeTitle,
            ]}
          >
            {track.title}
          </Text>
          <Text
            numberOfLines={1}
            style={styles.artist}
          >
            {track.artist} {track.album ? `• ${track.album}` : ''}
          </Text>
        </View>

        {/* Duration */}
        <Text style={styles.duration}>
          {formatDuration(track.duration)}
        </Text>
      </TouchableOpacity>

      {/* 3-Dots Menu Button */}
      <TouchableOpacity
        activeOpacity={0.6}
        onPress={handleMore}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={styles.moreButton}
      >
        <MoreVertical size={18} color={PALETTE.textMuted} />
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginVertical: 2,
  },
  trackMainTouch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activeContainer: {
    backgroundColor: 'rgba(124, 58, 237, 0.12)',
    borderColor: PALETTE.surfaceBorder,
    borderWidth: 1,
  },
  imageWrapper: {
    position: 'relative',
    width: 48,
    height: 48,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: PALETTE.surface,
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  placeholderArtwork: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
  },
  infoWrapper: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: PALETTE.textPrimary,
    letterSpacing: -0.2,
  },
  activeTitle: {
    color: PALETTE.softHighlight,
    fontWeight: '700',
  },
  artist: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  duration: {
    fontSize: 12,
    color: PALETTE.textMuted,
    fontVariant: ['tabular-nums'],
  },
  moreButton: {
    padding: 6,
    borderRadius: 8,
  },
});
