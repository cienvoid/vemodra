import React, { ReactNode } from 'react';
import { Pressable, StyleSheet, ViewStyle, StyleProp, Insets } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

interface TactileButtonProps {
  onPress?: () => void;
  onLongPress?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  activeScale?: number;
  disabled?: boolean;
  hitSlop?: Insets | number;
}

const SPRING_CONFIG = {
  damping: 15,
  stiffness: 250,
  mass: 0.8,
};

export const TactileButton: React.FC<TactileButtonProps> = ({
  onPress,
  onLongPress,
  children,
  style,
  activeScale = 0.96,
  disabled = false,
  hitSlop,
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scale.value }],
    };
  });

  const handlePressIn = () => {
    if (disabled) return;
    scale.value = withSpring(activeScale, SPRING_CONFIG);
  };

  const handlePressOut = () => {
    if (disabled) return;
    scale.value = withSpring(1, SPRING_CONFIG);
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      style={style}
    >
      <Animated.View style={animatedStyle}>
        {children}
      </Animated.View>
    </Pressable>
  );
};
