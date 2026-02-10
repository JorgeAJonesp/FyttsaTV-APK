import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Video from 'react-native-video';

const { width, height } = Dimensions.get('window');

interface CoolLoaderProps {
  visible: boolean;
  text?: string;
}

const CoolLoader: React.FC<CoolLoaderProps> = ({ visible }) => {
  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Video
        source={require('../assets/BufferTV.mp4')}
        style={styles.videoLoader}
        resizeMode="contain"
        repeat={true}
        paused={false}
        muted={true} // Mute audio for better performance
        playInBackground={false}
        playWhenInactive={false}
        ignoreSilentSwitch="ignore"
        minLoadRetryCount={5}
        bufferConfig={{
          minBufferMs: 15000,
          maxBufferMs: 50000,
          bufferForPlaybackMs: 2500,
          bufferForPlaybackAfterRebufferMs: 5000,
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.95)', // Background color to ensure visibility
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    elevation: 10,
  },
  videoLoader: {
    width: width * 0.4, // Adjust size as needed, maybe 40% of screen width
    height: width * 0.4, // Keep it square or adjust aspect ratio based on video
  },
});

export default React.memo(CoolLoader);
