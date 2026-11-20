import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  Platform,
  PanResponder,
} from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Home, Search, ListMusic, User } from 'lucide-react-native';
import { PALETTE } from '../../theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const INNER_PADDING = 6;
const NUM_TABS = 4;
const DEFAULT_BAR_LEFT = 18;

export const IOSGlassTabBar: React.FC<BottomTabBarProps> = ({
  state,
  navigation,
}) => {
  const icons = [Home, Search, ListMusic, User];
  const labels = ['Beranda', 'Cari', 'Koleksi', 'Profil'];

  const [barWidth, setBarWidth] = useState<number>(SCREEN_WIDTH - 36);
  const [activeHoverIndex, setActiveHoverIndex] = useState<number | null>(null);

  const usableWidth = Math.max(0, barWidth - INNER_PADDING * 2);
  const tabWidth = usableWidth > 0 ? usableWidth / NUM_TABS : (SCREEN_WIDTH - 48) / NUM_TABS;

  // Always use refs for state & navigation to completely eliminate stale closures!
  const stateRef = useRef(state);
  stateRef.current = state;

  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;

  const tabWidthRef = useRef(tabWidth);
  tabWidthRef.current = tabWidth;

  const indicatorAnim = useRef(new Animated.Value(state.index * tabWidth)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const isInteracting = useRef(false);

  // Sync indicator when navigation tab changes externally
  useEffect(() => {
    if (!isInteracting.current && tabWidth > 0) {
      Animated.spring(indicatorAnim, {
        toValue: state.index * tabWidth,
        useNativeDriver: true,
        friction: 8,
        tension: 70,
      }).start();
    }
  }, [state.index, tabWidth]);

  // Robust calculation of tab index from screen X coordinate
  const getTabIndex = (screenX: number): number => {
    const currentTabW = tabWidthRef.current > 0 ? tabWidthRef.current : (SCREEN_WIDTH - 48) / NUM_TABS;
    const leftEdge = DEFAULT_BAR_LEFT + INNER_PADDING;
    const localX = screenX - leftEdge;
    const idx = Math.floor(localX / currentTabW);
    return Math.max(0, Math.min(NUM_TABS - 1, idx));
  };

  // Continuous pill position that fluidly follows finger
  const getPillPosition = (screenX: number): number => {
    const currentTabW = tabWidthRef.current > 0 ? tabWidthRef.current : (SCREEN_WIDTH - 48) / NUM_TABS;
    const leftEdge = DEFAULT_BAR_LEFT + INNER_PADDING;
    const localX = screenX - leftEdge;
    const targetPos = localX - currentTabW / 2;
    const maxPos = (NUM_TABS - 1) * currentTabW;
    return Math.max(0, Math.min(maxPos, targetPos));
  };

  // High-performance iOS unified PanResponder (tap & drag in one seamless gesture)
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,

      onPanResponderGrant: (evt, gestureState) => {
        isInteracting.current = true;

        // Subtle liquid scale expansion feedback
        Animated.spring(scaleAnim, {
          toValue: 1.04,
          useNativeDriver: true,
          friction: 6,
          tension: 90,
        }).start();

        const screenX = evt.nativeEvent.pageX || gestureState.x0;
        const targetIdx = getTabIndex(screenX);
        setActiveHoverIndex(targetIdx);

        const currentTabW = tabWidthRef.current > 0 ? tabWidthRef.current : (SCREEN_WIDTH - 48) / NUM_TABS;
        Animated.spring(indicatorAnim, {
          toValue: targetIdx * currentTabW,
          useNativeDriver: true,
          friction: 8,
          tension: 80,
        }).start();
      },

      onPanResponderMove: (evt, gestureState) => {
        const screenX =
          gestureState.moveX > 0
            ? gestureState.moveX
            : evt.nativeEvent.pageX || gestureState.x0 + gestureState.dx;

        const targetPillX = getPillPosition(screenX);
        indicatorAnim.setValue(targetPillX);

        const currentHoverIdx = getTabIndex(screenX);
        setActiveHoverIndex(currentHoverIdx);
      },

      onPanResponderRelease: (evt, gestureState) => {
        isInteracting.current = false;

        // Reset scale
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          friction: 6,
          tension: 80,
        }).start();

        const screenX =
          gestureState.moveX > 0
            ? gestureState.moveX
            : evt.nativeEvent.pageX || gestureState.x0 + gestureState.dx;

        const finalIndex = getTabIndex(screenX);
        setActiveHoverIndex(null);

        const currentTabW = tabWidthRef.current > 0 ? tabWidthRef.current : (SCREEN_WIDTH - 48) / NUM_TABS;

        // High-precision spring snap to final tab position
        Animated.spring(indicatorAnim, {
          toValue: finalIndex * currentTabW,
          useNativeDriver: true,
          friction: 7,
          tension: 70,
        }).start();

        // ALWAYS USE stateRef.current & navigationRef.current to completely eliminate stale closures!
        const currentState = stateRef.current;
        const currentNav = navigationRef.current;
        const targetRoute = currentState.routes[finalIndex];

        if (targetRoute) {
          const isFocused = currentState.index === finalIndex;

          const event = currentNav.emit({
            type: 'tabPress',
            target: targetRoute.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            currentNav.navigate(targetRoute.name);
          }
        }
      },

      onPanResponderTerminate: () => {
        isInteracting.current = false;
        setActiveHoverIndex(null);

        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
        }).start();

        const currentTabW = tabWidthRef.current > 0 ? tabWidthRef.current : (SCREEN_WIDTH - 48) / NUM_TABS;
        Animated.spring(indicatorAnim, {
          toValue: stateRef.current.index * currentTabW,
          useNativeDriver: true,
          friction: 7,
          tension: 70,
        }).start();
      },
    })
  ).current;

  return (
    <View style={styles.floatingContainer} pointerEvents="box-none">
      <View
        style={styles.glassBar}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - barWidth) > 1) {
            setBarWidth(w);
          }
        }}
        {...panResponder.panHandlers}
      >
        {/* Animated Sliding Liquid Glass Pill Indicator */}
        {tabWidth > 0 && (
          <Animated.View
            style={[
              styles.activePill,
              {
                width: tabWidth,
                transform: [
                  { translateX: indicatorAnim },
                  { scale: scaleAnim },
                ],
              },
            ]}
          />
        )}

        {/* Tab Items Row (Visual presentation only; touches handled seamlessly above) */}
        <View style={styles.tabsRow} pointerEvents="none">
          {state.routes.map((route, index) => {
            const isSelected =
              activeHoverIndex !== null
                ? activeHoverIndex === index
                : state.index === index;
            const IconComponent = icons[index] || Home;
            const label = labels[index] || route.name;

            const iconColor = isSelected ? PALETTE.softHighlight : PALETTE.textMuted;

            return (
              <View key={route.key} style={styles.tabItem}>
                <View style={styles.iconWrapper}>
                  <IconComponent
                    size={20}
                    color={iconColor}
                    strokeWidth={isSelected ? 2.4 : 1.8}
                  />
                </View>

                <Text
                  style={[
                    styles.tabLabel,
                    isSelected && styles.tabLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>

                {isSelected && (
                  <View style={styles.activeDot} />
                )}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 16,
    left: DEFAULT_BAR_LEFT,
    right: DEFAULT_BAR_LEFT,
    alignItems: 'center',
    zIndex: 99,
  },
  glassBar: {
    width: '100%',
    height: 64,
    backgroundColor: 'rgba(20, 16, 32, 0.88)',
    borderRadius: 32,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: INNER_PADDING,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 14,
  },
  activePill: {
    position: 'absolute',
    left: INNER_PADDING,
    top: 6,
    bottom: 6,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(124, 58, 237, 0.32)',
    borderWidth: 1.2,
    borderColor: 'rgba(196, 181, 253, 0.45)',
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.75,
    shadowRadius: 10,
    elevation: 6,
  },
  tabsRow: {
    flexDirection: 'row',
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: 4,
  },
  iconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: PALETTE.textMuted,
    marginTop: 3,
    letterSpacing: -0.2,
  },
  tabLabelActive: {
    color: PALETTE.softHighlight,
    fontWeight: '800',
  },
  activeDot: {
    position: 'absolute',
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: PALETTE.softHighlight,
  },
});
