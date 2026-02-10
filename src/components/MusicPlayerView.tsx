import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  Easing,
  Image,
  PanResponder,
  TouchableOpacity,
  Pressable,
  useTVEventHandler,
} from 'react-native';
import Svg, {
  Path,
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Rect,
  Ellipse,
} from 'react-native-svg';

const { width, height } = Dimensions.get('window');

interface MusicPlayerViewProps {
  currentMusic: { name?: string; url?: string } | null;
  isPlaying: boolean;
  isFullScreen?: boolean;
  duration?: number;
  currentTime?: number;
  playlist?: any[];
  currentIndex?: number;
  volume?: number;
  onVolumeChange?: (volume: number) => void;
  onPlayPause?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onShuffle?: () => void;
  onRepeat?: () => void;
}

const logoSource = require('../assets/Logo_videos.png');

// --- ICONS ---

const PlayIcon = ({ size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 5v14l11-7z" fill="white" />
  </Svg>
);

const PauseIcon = ({ size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="white" />
  </Svg>
);

const SkipBackIcon = ({ size = 24, color = 'white' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" fill={color} />
  </Svg>
);

const SkipForwardIcon = ({ size = 24, color = 'white' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" fill={color} />
  </Svg>
);

const ShuffleIcon = ({ size = 24, color = 'white', opacity = 1 }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    opacity={opacity}
  >
    <Path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
  </Svg>
);

const RepeatIcon = ({ size = 24, color = 'white', opacity = 1 }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    opacity={opacity}
  >
    <Path d="M17 1l4 4-4 4" />
    <Path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <Path d="M7 23l-4-4 4-4" />
    <Path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </Svg>
);

const VolumeIcon = ({ size = 24, level = 1, color = 'white' }) => {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M11 5L6 9H2v6h4l5 4V5z" fill={color} strokeWidth={0} />
      {/* Waves based on level */}
      {level > 0 && <Path d="M15.54 8.46a5 5 0 0 1 0 7.07" />}
      {level > 0.5 && <Path d="M19.07 4.93a10 10 0 0 1 0 14.14" />}
      {level === 0 && <Path d="M23 9l-6 6M17 9l6 6" />}
    </Svg>
  );
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// --- COMPONENT ---

const MusicPlayerView = ({
  currentMusic,
  isPlaying,
  isFullScreen = false,
  duration = 0,
  currentTime = 0,
  playlist = [],
  currentIndex = 0,
  volume = 1.0,
  onVolumeChange = () => {},
  onPlayPause = () => {},
  onNext = () => {},
  onPrev = () => {},
  onShuffle = () => {},
  onRepeat = () => {},
}: MusicPlayerViewProps) => {
  // --- COMPONENTES ---

  interface FocusableButtonProps {
    onPress?: () => void;
    style?: any;
    children: React.ReactNode;
    activeScale?: number;
  }

  const FocusableButton = ({
    onPress,
    style,
    children,
    activeScale = 1.1,
  }: FocusableButtonProps) => {
    const [focused, setFocused] = useState(false);
    const scale = useRef(new Animated.Value(1)).current;

    useEffect(() => {
      Animated.spring(scale, {
        toValue: focused ? activeScale : 1,
        useNativeDriver: true,
        friction: 4,
      }).start();
    }, [focused]);

    return (
      <AnimatedPressable
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }: any) => [
          style,
          {
            transform: [{ scale }],
            opacity: pressed ? 0.7 : 1,
            // Use a more subtle focus indicator if desired,
            // but for now let's just ensure it doesn't break layout.
            borderWidth: focused ? 2 : 0,
            borderColor: '#00E5FF',
            borderRadius: style?.borderRadius || 0,
          },
        ]}
      >
        {children}
      </AnimatedPressable>
    );
  };

  const spinValue = useRef(new Animated.Value(0)).current;
  const [sliderWidth, setSliderWidth] = useState(0);
  const [sliderPageX, setSliderPageX] = useState(0); // Absolute X position
  const [isSliderFocused, setIsSliderFocused] = useState(false);
  const sliderRef = useRef<View>(null);

  // TV Remote D-pad Left/Right for volume when slider is focused
  useTVEventHandler((evt: any) => {
    if (
      isSliderFocused &&
      (evt.eventType === 'left' || evt.eventType === 'right')
    ) {
      const step = 0.05;
      const newVol =
        evt.eventType === 'left'
          ? Math.max(0, volume - step)
          : Math.min(1, volume + step);
      onVolumeChange(newVol);
    }
  });

  // Volume Pan Responder
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true, // Capture efficiently
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt, gestureState) => {
        // Initial touch - use x0 (screen coords)
        updateVolume(gestureState.x0);
      },
      onPanResponderMove: (evt, gestureState) => {
        // Dragging - use moveX (screen coords)
        updateVolume(gestureState.moveX);
      },
    }),
  ).current;

  const updateVolume = (touchX: number) => {
    if (sliderWidth > 0) {
      // Calculate relative position given the slider's absolute X
      const relativeX = touchX - sliderPageX;
      const newVol = Math.max(0, Math.min(1, relativeX / sliderWidth));
      onVolumeChange(newVol);
    }
  };

  useEffect(() => {
    if (isPlaying) {
      Animated.loop(
        Animated.timing(spinValue, {
          toValue: 1,
          duration: 20000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ).start();
    } else {
      spinValue.stopAnimation();
    }
  }, [isPlaying]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  if (!currentMusic) return null;

  const rawName = currentMusic.name || 'Desconocido';
  const title = rawName
    .replace(/^\d{13,}-/, '')
    .replace(/^\d+-/, '')
    .replace(/\.(mp3|wav|aac|m4a|flac)$/i, '')
    .replace(/_/g, ' ');

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const currentTrackNum = (currentIndex || 0) + 1;
  const totalTracks = playlist?.length || 1;
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  if (isFullScreen) {
    return (
      <View style={styles.container}>
        {/* Background Gradient Simulation */}
        <View style={styles.bgBlobLeft} />
        <View style={styles.bgBlobRight} />

        {/* --- LEFT COLUMN: 3D GLASS ORB --- */}
        <View style={styles.leftColumn}>
          <View style={styles.orbContainer}>
            {/* Spinning Visualizer Ring */}
            <Animated.View
              style={{
                position: 'absolute',
                width: 440,
                height: 440,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ rotate: spin }],
              }}
            >
              {Array.from({ length: 24 }).map((_, i) => (
                <View
                  key={i}
                  style={{
                    position: 'absolute',
                    width: 4,
                    height: 4, // Small dots
                    backgroundColor: 'rgba(255,255,255,0.3)',
                    borderRadius: 2,
                    transform: [
                      { rotate: `${i * (360 / 24)}deg` },
                      { translateY: -190 }, // Dot Radius
                    ],
                  }}
                />
              ))}
            </Animated.View>

            {/* THE GLOSSY ORB (Using SVG) */}
            <View
              style={{
                width: 320,
                height: 320,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Svg height="320" width="320" viewBox="0 0 320 320">
                <Defs>
                  {/* Shadow behind orb */}
                  <RadialGradient
                    id="orbShadow"
                    cx="50%"
                    cy="50%"
                    rx="50%"
                    ry="50%"
                    fx="50%"
                    fy="50%"
                  >
                    <Stop offset="0%" stopColor="#6f42c1" stopOpacity="0.6" />
                    <Stop offset="100%" stopColor="#1a1a2e" stopOpacity="0" />
                  </RadialGradient>

                  {/* Sphere Body Gradient */}
                  <RadialGradient
                    id="orbBody"
                    cx="30%"
                    cy="30%"
                    rx="80%"
                    ry="80%"
                    fx="30%"
                    fy="30%"
                  >
                    <Stop offset="0%" stopColor="#a37eba" stopOpacity="1" />
                    <Stop offset="40%" stopColor="#663399" stopOpacity="1" />
                    <Stop offset="100%" stopColor="#320b54" stopOpacity="1" />
                  </RadialGradient>

                  {/* Gloss Reflection (Top) */}
                  <LinearGradient id="orbGloss" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0%" stopColor="white" stopOpacity="0.7" />
                    <Stop offset="100%" stopColor="white" stopOpacity="0" />
                  </LinearGradient>
                </Defs>

                {/* Outer Glow/Shadow */}
                <Circle cx="160" cy="160" r="150" fill="url(#orbShadow)" />

                {/* Main Sphere Body */}
                <Circle cx="160" cy="160" r="120" fill="url(#orbBody)" />

                {/* Gloss Overlay */}
                <Ellipse
                  cx="160"
                  cy="90"
                  rx="80"
                  ry="40"
                  fill="url(#orbGloss)"
                  opacity="0.4"
                />

                {/* Bottom Highlight (Rim Light) */}
                <Path
                  d="M80,220 Q160,280 240,220"
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth="4"
                  fill="none"
                />
              </Svg>

              {/* Logo Centered (On top of SVG) */}
              <View style={styles.logoOverlay}>
                <Image
                  source={logoSource}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
            </View>
          </View>
        </View>

        {/* --- RIGHT COLUMN: INFO & CONTROLS --- */}
        <View style={styles.rightColumn}>
          <View style={styles.infoWrapper}>
            {/* Playlist Nav Badge */}
            <View style={styles.navBadge}>
              <Text style={styles.navBadgeArrow}>‹</Text>
              <Text style={styles.navBadgeText}>LISTA DE REPRODUCCIÓN</Text>
              <Text style={styles.navBadgeArrow}>›</Text>
            </View>

            <View style={styles.trackCounter}>
              <Text style={styles.trackCounterText}>
                PISTA {currentTrackNum} DE {totalTracks}
              </Text>
            </View>

            {/* Song Title */}
            <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
              {title}
            </Text>
            <Text style={styles.artist}>FyttsaTV Música</Text>

            {/* Progress Bar (Styled) */}
            <View style={styles.progressContainer}>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
                <Text style={styles.timeText}>{formatTime(duration)}</Text>
              </View>
              <View style={styles.progressBarBg}>
                <View
                  style={[
                    styles.progressBarFill,
                    { width: `${progressPercent}%` },
                  ]}
                />
                <View
                  style={[
                    styles.progressHandle,
                    { left: `${progressPercent}%` },
                  ]}
                />
              </View>
            </View>

            {/* Controls */}
            <View style={styles.controlsRow}>
              <FocusableButton
                style={styles.secondaryBtn}
                activeScale={1.2}
                onPress={() => {
                  console.log('[MusicPlayerView] Shuffle pressed');
                  onShuffle();
                }}
              >
                <ShuffleIcon size={20} color="#00ffcc" opacity={0.7} />
              </FocusableButton>

              <FocusableButton
                style={styles.navBtn}
                onPress={() => {
                  console.log('[MusicPlayerView] Prev pressed');
                  onPrev();
                }}
                activeScale={1.1}
              >
                <SkipBackIcon size={24} color="#ccc" />
              </FocusableButton>

              {/* Play Button */}
              <FocusableButton
                style={styles.playBtnContainer}
                onPress={onPlayPause}
                activeScale={1.1}
              >
                <Svg height="72" width="72" viewBox="0 0 72 72">
                  <Defs>
                    <LinearGradient
                      id="playBtnGrad"
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <Stop offset="0" stopColor="#00E5FF" stopOpacity="1" />
                      <Stop offset="1" stopColor="#00BFA5" stopOpacity="1" />
                    </LinearGradient>
                    <RadialGradient
                      id="playBtnShadow"
                      cx="50%"
                      cy="50%"
                      rx="50%"
                      ry="50%"
                    >
                      <Stop
                        offset="50%"
                        stopColor="#00E5FF"
                        stopOpacity="0.3"
                      />
                      <Stop offset="100%" stopColor="#00E5FF" stopOpacity="0" />
                    </RadialGradient>
                  </Defs>
                  {/* Glow */}
                  <Circle cx="36" cy="36" r="35" fill="url(#playBtnShadow)" />
                  {/* Button */}
                  <Circle cx="36" cy="36" r="28" fill="url(#playBtnGrad)" />
                </Svg>
                <View style={styles.playIconOverlay}>
                  {isPlaying ? <PauseIcon size={28} /> : <PlayIcon size={28} />}
                </View>
              </FocusableButton>

              <FocusableButton
                style={styles.navBtn}
                onPress={() => {
                  console.log('[MusicPlayerView] Next pressed');
                  onNext();
                }}
                activeScale={1.1}
              >
                <SkipForwardIcon size={24} color="#ccc" />
              </FocusableButton>

              <FocusableButton
                style={styles.secondaryBtn}
                onPress={onRepeat}
                activeScale={1.2}
              >
                <RepeatIcon size={20} color="#00ffcc" opacity={0.7} />
              </FocusableButton>
            </View>

            {/* VOLUME CONTROL SLIDER */}
            <View style={styles.bottomControls}>
              <FocusableButton
                style={{ padding: 10 }}
                onPress={() => onVolumeChange(volume > 0 ? 0 : 0.5)}
              >
                <VolumeIcon
                  size={24}
                  color="rgba(255,255,255,0.6)"
                  level={volume}
                />
              </FocusableButton>

              {/* Focusable Slider Container */}
              <Pressable
                onFocus={() => setIsSliderFocused(true)}
                onBlur={() => setIsSliderFocused(false)}
                style={({ focused }) => [
                  styles.volumeBarContainer,
                  {
                    // Remove border from container to avoid giant box
                    // We'll use the inner bar for focus feedback if needed
                  },
                ]}
                ref={sliderRef}
                collapsable={false}
                onLayout={() => {
                  sliderRef.current?.measure(
                    (x, y, width, height, pageX, pageY) => {
                      setSliderWidth(width);
                      setSliderPageX(pageX);
                    },
                  );
                }}
                {...panResponder.panHandlers}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.volumeBarBg,
                    isSliderFocused && {
                      borderColor: '#00E5FF',
                      borderWidth: 2,
                      // Expand slightly for focus to create a ring effect around the track
                      marginVertical: -4,
                      marginHorizontal: -6,
                      paddingHorizontal: 6,
                      borderRadius: 6,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.volumeBarFill,
                      { width: `${volume * 100}%` },
                    ]}
                  />
                  <View
                    style={[styles.volumeHandle, { left: `${volume * 100}%` }]}
                  />
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // MINIPLAYER
  return (
    <View style={styles.miniContainer}>
      <View style={styles.miniIconContainer}>
        <Image
          source={logoSource}
          style={{ width: 24, height: 24 }}
          resizeMode="contain"
        />
      </View>
      <View style={styles.textContainer}>
        <Text style={styles.miniTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.miniStatus}>
          {isPlaying ? 'Reproduciendo' : 'Pausado'} • {formatTime(currentTime)}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#120c24',
    flexDirection: 'row',
    zIndex: 10,
    overflow: 'hidden',
  },
  bgBlobLeft: {
    position: 'absolute',
    top: -100,
    left: -100,
    width: 800,
    height: 800,
    borderRadius: 400,
    backgroundColor: '#2a1a4a', // Lighter Purple Gradient
    opacity: 0.3,
  },
  bgBlobRight: {
    position: 'absolute',
    bottom: -200,
    right: -200,
    width: 900,
    height: 900,
    borderRadius: 450,
    backgroundColor: '#1a1a2e', // Very Dark Blue/Purple
    opacity: 0.8,
  },

  leftColumn: {
    flex: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbContainer: {
    width: 440,
    height: 440,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  logoOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 140, // Centered Logo Size
    height: 70,
    opacity: 1,
    // tintColor: 'white', // Removed to show original image colors
  },

  rightColumn: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: 60,
    paddingLeft: 20,
  },
  infoWrapper: {
    width: '100%',
    maxWidth: 480,
  },

  navBadge: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 24,
    alignItems: 'center',
  },
  navBadgeText: {
    color: '#00E5FF',
    fontSize: 11,
    fontWeight: '700',
    marginHorizontal: 10,
    letterSpacing: 1.2,
  },
  navBadgeArrow: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
  },

  trackCounter: {
    alignSelf: 'center',
    marginBottom: 8,
  },
  trackCounterText: {
    color: '#00E5FF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    opacity: 0.8,
  },

  title: {
    color: 'white',
    fontSize: 34,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  artist: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 48,
    fontFamily: 'sans-serif-light',
  },

  // Progress Bar
  progressContainer: {
    marginBottom: 40,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  timeText: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 12,
    fontFamily: 'monospace',
  },
  progressBarBg: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#00E5FF', // Cyan accent
    borderRadius: 2,
  },
  progressHandle: {
    position: 'absolute',
    top: -5,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'white',
    marginLeft: -7,
    shadowColor: '#00E5FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 6,
  },

  // Controls
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 30,
  },
  navBtn: {
    width: 48,
    height: 48,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 20,
  },
  playBtnContainer: {
    width: 72,
    height: 72,
    borderRadius: 36, // Ensure circular focus ring
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIconOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },

  bottomControls: {
    marginTop: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    width: '100%',
  },
  volumeBarContainer: {
    flex: 1,
    height: 30, // Hit slop
    justifyContent: 'center',
    marginLeft: 15,
    marginRight: 10,
  },
  volumeBarBg: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    width: '100%',
  },
  volumeBarFill: {
    height: '100%',
    backgroundColor: '#00E5FF',
    borderRadius: 2,
  },
  volumeHandle: {
    position: 'absolute',
    top: -6,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'white',
    marginLeft: -8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },

  miniContainer: {
    position: 'absolute',
    top: 20,
    right: 20,
    backgroundColor: 'rgba(18, 12, 36, 0.95)',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    maxWidth: 320,
    zIndex: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  miniIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  miniTitle: {
    color: 'white',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  miniStatus: {
    color: '#00E5FF',
    fontSize: 11,
  },
});

export default MusicPlayerView;
