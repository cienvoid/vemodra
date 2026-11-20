import React from 'react';
import { View, Image, StyleSheet, Platform, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { User, History } from 'lucide-react-native';
import { PALETTE } from '../../theme/colors';
import { TactileButton } from '../common/TactileButton';

interface GreetingHeaderProps {
  displayName?: string;
  photoUri: string | null;
  onProfilePress: () => void;
  onHistoryPress: () => void;
}

export const GreetingHeader: React.FC<GreetingHeaderProps> = ({
  photoUri,
  onProfilePress,
  onHistoryPress,
}) => {
  const insets = useSafeAreaInsets();
  // Snug fit right below status bar without excessive gap
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 20
  );

  return (
    <View style={[styles.container, { paddingTop: topInset }]}>
      {/* Mini Profile Avatar on Top Left */}
      <TactileButton onPress={onProfilePress}>
        <View style={styles.avatarRing}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.avatarImage} />
          ) : (
            <View style={styles.placeholderAvatar}>
              <User size={16} color={PALETTE.softHighlight} />
            </View>
          )}
        </View>
      </TactileButton>

      {/* Playback History Button on Top Right */}
      <TactileButton
        onPress={onHistoryPress}
        style={styles.historyBtn}
      >
        <History size={16} color={PALETTE.softHighlight} />
      </TactileButton>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  avatarRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    padding: 1.5,
    backgroundColor: PALETTE.primary,
    borderWidth: 1.5,
    borderColor: PALETTE.softHighlight,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 3,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  placeholderAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    backgroundColor: PALETTE.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(124, 58, 237, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
});
