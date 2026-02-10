import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  AppState,
  TouchableOpacity,
  FlatList,
  useTVEventHandler,
  HWEvent,
  LogBox,
  Image,
  Pressable,
  PanResponder,
} from 'react-native';
import MusicPlayerView from '../components/MusicPlayerView';
import Video, { VideoRef } from 'react-native-video';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { ApiService, BASE_URL } from '../services/api';
import { StorageService } from '../services/storage';
import { socketService } from '../services/socket';
import CoolLoader from '../components/CoolLoader';

// Define navigation types
type RootStackParamList = {
  Pairing: undefined;
  Player: undefined;
};

const PlayerScreen = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const [deviceCode, setDeviceCode] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState<string>('');
  const [content, setContent] = useState<any>(null); // Current video
  const [playlist, setPlaylist] = useState<any[]>([]); // Full video playlist
  const [musicPlaylist, setMusicPlaylist] = useState<any[]>([]); // Full music playlist
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentMusicIndex, setCurrentMusicIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [musicPaused, setMusicPaused] = useState(false); // Music playback state
  const [showControls, setShowControls] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [volume, setVolume] = useState(1.0);
  const [musicVolume, setMusicVolume] = useState(0.5); // Default background music volume
  const [musicContent, setMusicContent] = useState<any>(null); // Current music
  const [progress, setProgress] = useState({
    currentTime: 0,
    seekableDuration: 0,
  });
  const [musicProgress, setMusicProgress] = useState({
    currentTime: 0,
    seekableDuration: 0,
  });
  const videoRef = useRef<VideoRef>(null);
  const musicRef = useRef<VideoRef>(null); // Ref for audio player
  const controlsTimeout = useRef<any>(null);

  // Seeking State
  const [isSeeking, setIsSeeking] = useState(false);
  const [serverDebug, setServerDebug] = useState<any>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [seekValue, setSeekValue] = useState(0); // 0 to 1
  const progressBarWidth = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: evt => {
        setIsSeeking(true);
        // Calculate initial position
        if (progressBarWidth.current > 0) {
          const newProgress = Math.min(
            Math.max(evt.nativeEvent.locationX / progressBarWidth.current, 0),
            1,
          );
          setSeekValue(newProgress);
        }
        // Optional: Pause video while dragging?
      },
      onPanResponderMove: (evt, gestureState) => {
        if (progressBarWidth.current > 0) {
          // We need to use moveX and offset, but since we don't have absolute coordinates of the bar easily,
          // we might rely on the initial grant location + dx.
          // Better approach for absolute bar: use evt.nativeEvent.locationX is only for start.
          // Let's use the accumulated dx.
          // Re-calculating based on start + dx is safer.
        }
        // Alternative: Just use the gestureState.moveX if we knew the bar's screen coordinates.
        // Let's stick to a simpler "tap to seek" for now OR ensure we track the value.

        // Actually, most robust way without onLayout measurements of page X is:
        // Store initial seek value on Grant, then add delta.
      },
      // Let's retry the implementation below with correct logic
      onPanResponderRelease: (evt, gestureState) => {
        setIsSeeking(false);
        // We will implement the seek logic in the view section
      },
    }),
  ).current;

  // Let's refine the PanResponder completely in the next step to be self-contained

  // Ignore specific socket errors in the UI (LogBox)
  useEffect(() => {
    LogBox.ignoreLogs(['[SocketService] Connection Error']);
  }, []);

  useEffect(() => {
    const init = async () => {
      const code = await StorageService.getDeviceCode();
      const name = await StorageService.getDeviceName();

      if (!code) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Pairing' }],
        });
        return;
      }
      setDeviceCode(code);
      setDeviceName(name || 'Device');

      // Conectar socket
      socketService.connect(code);

      // Don't set loading(false) immediately. Wait for sync or timeout.
      // Safety timeout: if no content received in 3 seconds, show "No Content"
      setTimeout(() => {
        setLoading(false);
      }, 3000);
    };
    init();

    return () => {
      socketService.disconnect();
      if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    };
  }, [navigation]);

  // Seek function
  const seek = (seconds: number) => {
    if (videoRef.current && progress.seekableDuration) {
      const newTime = Math.max(
        0,
        Math.min(progress.currentTime + seconds, progress.seekableDuration),
      );

      setIsSeeking(true);
      videoRef.current.seek(newTime);
      // Optimistic update
      setProgress(prev => ({ ...prev, currentTime: newTime }));

      // Release seek lock after a delay
      setTimeout(() => setIsSeeking(false), 1000);

      // Show controls when seeking
      if (!showControls) setShowControls(true);
      resetControlsTimeout();
    }
  };

  // Hook for TV remote events
  // Hook for TV remote events
  useTVEventHandler((evt: HWEvent) => {
    if (!evt) return;

    // Check if in Music Only Mode (FullScreen)
    const isMusicMode = musicContent && !content;

    if (isMusicMode) {
      if (evt.eventType === 'up') {
        setMusicVolume(prev => Math.min(prev + 0.1, 1));
        return;
      }
      if (evt.eventType === 'down') {
        setMusicVolume(prev => Math.max(prev - 0.1, 0));
        return;
      }
      // Optional: Left/Right for Music Seek or Track could be added here
    }

    if (evt.eventType === 'playPause') {
      if (isMusicMode) {
        setMusicPaused(prev => !prev);
      } else {
        setPaused(prev => !prev);
        toggleControls();
      }
    } else if (evt.eventType === 'select') {
      // Allow select to be handled by focused buttons.
      // Only toggle if nothing is likely to be focused or if we want global behavior.
      // For now, let's see if removing this fixes the button issues.
      if (!isMusicMode) {
        toggleControls();
      }
    } else if (evt.eventType === 'left' || evt.eventType === 'rewind') {
      seek(-10); // Rewind 10s
    } else if (evt.eventType === 'right' || evt.eventType === 'fastForward') {
      seek(10); // Forward 10s
    } else if (evt.eventType === 'up' || evt.eventType === 'down') {
      if (!showControls) setShowControls(true);
      resetControlsTimeout();
    }
  });

  const toggleControls = () => {
    setShowControls(!showControls);
    if (!showControls) {
      resetControlsTimeout();
    }
  };

  const resetControlsTimeout = () => {
    if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    controlsTimeout.current = setTimeout(() => {
      setShowControls(false);
    }, 5000); // 5 seconds
  };

  // Polling Fallback & Sync
  useEffect(() => {
    if (!deviceCode) return;

    const checkStatus = async () => {
      try {
        const result = await ApiService.validateDevice(deviceCode);

        if (result.error) setApiError(result.error);

        if (result.isValid && result.device) {
          setApiError(null);
          if (result.debug_info) {
            setServerDebug(result.debug_info);
          }
          // Update name if changed
          if (result.device.name && result.device.name !== deviceName) {
            setDeviceName(result.device.name);
          }

          // --- VIDEO PLAYLIST SYNC ---
          let newPlaylist: any[] = [];
          if (result.device.playlist && result.device.playlist.length > 0) {
            newPlaylist = result.device.playlist;
          }

          // Sync Video Playlist
          if (newPlaylist.length > 0) {
            setPlaylist(prev => {
              if (
                prev.length === 0 ||
                JSON.stringify(prev) !== JSON.stringify(newPlaylist)
              ) {
                console.log(
                  'Updating video playlist: ' + newPlaylist.length + ' items',
                );
                return newPlaylist;
              }
              return prev;
            });

            // Initial Play Video
            if (!content) {
              console.log('Starting video playback');
              setContent(newPlaylist[0]);
              setCurrentIndex(0);
            }
          } else {
            // Clear if empty
            if (content) {
              setContent(null);
              setPlaylist([]);
            }
          }

          // --- MUSIC PLAYLIST SYNC ---
          let newMusicPlaylist: any[] = [];
          if (result.device.musicPlaylist) {
            console.log(
              '[Poll] Raw musicPlaylist:',
              result.device.musicPlaylist.length,
            );
            if (result.device.musicPlaylist.length > 0) {
              newMusicPlaylist = result.device.musicPlaylist;
            }
          } else {
            console.log('[Poll] No musicPlaylist in response');
          }

          // Sync Music Playlist
          if (newMusicPlaylist.length > 0) {
            setMusicPlaylist(prev => {
              if (
                prev.length === 0 ||
                JSON.stringify(prev) !== JSON.stringify(newMusicPlaylist)
              ) {
                console.log(
                  'Updating music playlist: ' +
                    newMusicPlaylist.length +
                    ' items',
                );
                return newMusicPlaylist;
              }
              return prev;
            });

            // Initial Play Music
            if (!musicContent) {
              console.log('Starting music playback');
              setMusicContent(newMusicPlaylist[0]);
              setCurrentMusicIndex(0);
            }
          } else {
            // Clear music if empty
            if (musicContent) {
              setMusicContent(null);
              setMusicPlaylist([]);
            }
          }
        }
      } catch (error) {
        console.error('Polling error:', error);
      } finally {
        // Stop loading if we've checked at least once (and have result or not)
        // This ensures if socket fails, we at least show "No Content" after this check
        setLoading(false);
      }
    };

    // Run immediately
    checkStatus();

    // Then interval
    const interval = setInterval(checkStatus, 5000);

    return () => clearInterval(interval);
  }, [deviceCode, deviceName, content, musicContent]);

  // Handle Video End
  const handleVideoEnd = () => {
    if (playlist.length > 0) {
      const nextIndex = (currentIndex + 1) % playlist.length;
      console.log(`Video ended. Next: ${nextIndex}`);
      setCurrentIndex(nextIndex);
      setContent(playlist[nextIndex]);
    }
  };

  // Handle Music End
  const handleMusicEnd = () => {
    if (musicPlaylist.length > 0) {
      const nextIndex = (currentMusicIndex + 1) % musicPlaylist.length;
      console.log(`Music ended. Next: ${nextIndex}`);
      setCurrentMusicIndex(nextIndex);
      setMusicContent(musicPlaylist[nextIndex]);
    }
  };

  // Escuchar eventos del socket y comandos
  useEffect(() => {
    if (!deviceCode) return;

    // Escuchar comandos generales (Protocolo FyttsaTV)
    const unsubscribeCommand = socketService.on('command', (data: any) => {
      console.log('Remote Command received:', data.command, data.payload);

      switch (data.command) {
        case 'play':
          setPaused(false);
          break;
        case 'pause':
          setPaused(true);
          break;
        case 'toggle_play':
          setPaused(prev => !prev);
          break;
        case 'next_video':
        case 'next_song':
          playNext();
          break;
        case 'prev_video':
        case 'prev_song':
          playPrev();
          break;
        case 'stop':
          setContent(null);
          break;
        case 'set_volume':
          if (data.payload && typeof data.payload.volume === 'number') {
            setVolume(data.payload.volume);
          }
          break;
        case 'refresh':
          // Soft refresh: re-init state
          setLoading(true);
          setContent(null);
          setPlaylist([]);
          // init() call is triggered by deviceCode dependency if we cleared it,
          // but we can just force it.
          break;
      }
    });

    // Escuchar cambios en carpetas (Protocolo FyttsaTV)
    const unsubscribeFolders = socketService.on(
      'folders:changed',
      (data: any) => {
        console.log('Folders changed event received:', data);
        // Forzar recarga inmediata de contenido
        setLoading(true);
        setPlaylist([]);
        setContent(null);
      },
    );

    // Escuchar comandos de reproducción (Legacy/Direct)
    const unsubscribePlay = socketService.on('play', (data: any) => {
      console.log('PLAY command received:', data);
      setContent(data);
      setLoading(false); // Content received, stop loading
    });

    const unsubscribeStop = socketService.on('stop', () => {
      console.log('STOP command received');
      setContent(null);
    });

    return () => {
      unsubscribeCommand();
      unsubscribeFolders();
      unsubscribePlay();
      unsubscribeStop();
    };
  }, [deviceCode, playlist, currentIndex]); // Added dependencies for command logic if needed

  const togglePlayPause = () => {
    setPaused(!paused);
    resetControlsTimeout();
  };

  const playNext = () => {
    if (playlist.length > 0) {
      const nextIndex = (currentIndex + 1) % playlist.length;
      setCurrentIndex(nextIndex);
      setContent(playlist[nextIndex]);
      setPaused(false);
    }
    resetControlsTimeout();
  };

  const playPrev = () => {
    if (playlist.length > 0) {
      const prevIndex = (currentIndex - 1 + playlist.length) % playlist.length;
      setCurrentIndex(prevIndex);
      setContent(playlist[prevIndex]);
      setPaused(false);
    }
    resetControlsTimeout();
  };

  const changeVolume = (delta: number) => {
    setVolume(prev => Math.max(0, Math.min(1, prev + delta)));
    resetControlsTimeout();
  };

  // --- MUSIC CONTROL HANDLERS ---
  const handlePlayPauseMusic = () => {
    setMusicPaused(prev => !prev);
  };

  const playNextMusic = () => {
    console.log('[Music] playNextMusic called');
    if (musicPlaylist.length > 0) {
      const nextIndex = (currentMusicIndex + 1) % musicPlaylist.length;
      console.log(`[Music] Skipping to next: ${nextIndex}`);
      setCurrentMusicIndex(nextIndex);
      setMusicContent(musicPlaylist[nextIndex]);
      setMusicPaused(false);
    }
  };

  const playPrevMusic = () => {
    console.log('[Music] playPrevMusic called');
    if (musicPlaylist.length > 0) {
      const prevIndex =
        (currentMusicIndex - 1 + musicPlaylist.length) % musicPlaylist.length;
      console.log(`[Music] Skipping to prev: ${prevIndex}`);
      setCurrentMusicIndex(prevIndex);
      setMusicContent(musicPlaylist[prevIndex]);
      setMusicPaused(false);
    }
  };

  const selectVideo = (index: number) => {
    setCurrentIndex(index);
    setContent(playlist[index]);
    setShowPlaylist(false);
    setPaused(false);
    resetControlsTimeout();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const onProgress = (data: {
    currentTime: number;
    seekableDuration: number;
  }) => {
    // Don't update state if user is dragging or seeking
    if (isSeeking) return;

    setProgress({
      currentTime: data.currentTime,
      seekableDuration: data.seekableDuration,
    });
  };
  const onLoad = (data: { duration: number }) => {
    setProgress(prev => ({ ...prev, seekableDuration: data.duration }));
  };

  // Reportar estado de reproducción al servidor (para el Dashboard)
  useEffect(() => {
    if (!deviceCode) return;

    const reportState = () => {
      // Basic state (Video wins if present)
      const baseState = {
        deviceCode,
        state: paused ? 'paused' : content ? 'playing' : 'idle',
        currentMedia: content
          ? {
              name: content.name || 'Video',
              type: 'video',
              duration: progress.seekableDuration,
            }
          : null,
        progress: progress.currentTime,
        volume: volume,
        playerType: 'video', // Default primary player
        // Add music info
        backgroundMusic: musicContent
          ? {
              isPlaying: !musicPaused,
              name: musicContent.name || 'Audio',
              volume: musicVolume,
            }
          : null,
      };

      socketService.emit('device:playback_state', baseState);
    };

    // Reportar inmediatamente al cambiar estado crítico
    reportState();

    // Reportar cada 5 segundos durante reproducción para mantener el dashboard sincronizado
    const interval = setInterval(reportState, 5000);
    return () => clearInterval(interval);
  }, [
    deviceCode,
    content,
    paused,
    volume,
    progress.currentTime,
    progress.seekableDuration,
    musicContent,
    musicPaused,
    musicVolume,
  ]);

  // Determine the full URL
  const getVideoSource = (url: string) => {
    if (!url) return { uri: '' };
    if (url.startsWith('http')) return { uri: url };
    // If relative, prepend base URL
    return {
      uri: `https://fyttsatv.com${url.startsWith('/') ? '' : '/'}${url}`,
    };
  };

  const musicSource = musicContent?.url
    ? getVideoSource(musicContent.url)
    : null;
  const videoSource = content?.url ? getVideoSource(content.url) : null;
  const logo = require('../assets/Logo_videos.png');

  return (
    <View style={styles.container}>
      {/* Visual Music Player Interface */}
      {musicContent && (
        <MusicPlayerView
          currentMusic={musicContent}
          isPlaying={!musicPaused}
          isFullScreen={!videoSource}
          duration={musicProgress.seekableDuration}
          currentTime={musicProgress.currentTime}
          playlist={musicPlaylist}
          currentIndex={currentMusicIndex}
          volume={musicVolume} // Pass current volume
          onVolumeChange={setMusicVolume} // Allow volume control
          onPlayPause={handlePlayPauseMusic}
          onNext={playNextMusic}
          onPrev={playPrevMusic}
          onShuffle={() => console.log('Shuffle not implemented yet')}
          onRepeat={() => console.log('Repeat not implemented yet')}
        />
      )}

      {/* Background Music Player */}
      {musicSource && (
        <Video
          key={musicContent?.url || 'music'}
          ref={musicRef}
          source={musicSource}
          style={{ width: 0, height: 0 }} // Hidden
          resizeMode="contain"
          controls={false}
          paused={musicPaused}
          volume={musicVolume}
          audioOutput="speaker"
          mixWithOthers="mix"
          playInBackground={true}
          ignoreSilentSwitch="ignore"
          repeat={false}
          minLoadRetryCount={5}
          onEnd={handleMusicEnd}
          onProgress={data => setMusicProgress(data)}
          onError={e => console.log('Music Error:', e)}
        />
      )}

      {/* Global Loader Overlay */}
      <CoolLoader
        visible={loading}
        text={content ? 'Cargando video...' : 'Sincronizando...'}
      />

      {videoSource ? (
        <>
          <Video
            key={content?.url || currentIndex} // Force full remount on video change
            ref={videoRef}
            source={videoSource}
            style={styles.video}
            resizeMode="contain"
            controls={false}
            paused={paused}
            volume={volume} // Software controlled volume
            audioOutput="speaker" // Ensure speaker output
            mixWithOthers="mix" // Mix with other sounds if needed
            playInBackground={false} // Claim audio focus
            ignoreSilentSwitch="ignore" // Useful for some devices
            repeat={false} // Disable repeat so onEnd fires
            minLoadRetryCount={5}
            // "auto" type removed to fix TS error (default behavior works for HLS)
            bufferConfig={{
              minBufferMs: 15000,
              maxBufferMs: 50000,
              bufferForPlaybackMs: 2500,
              bufferForPlaybackAfterRebufferMs: 5000,
            }}
            onEnd={handleVideoEnd} // Next video logic
            onProgress={onProgress}
            onLoad={onLoad}
            onBuffer={() => console.log('Buffering...')}
            onError={e => {
              console.log('Video Error:', e);
              // Optional: show error on screen
            }}
          />

          {/* Logo Overlay (Discrete) */}
          <View style={styles.logoOverlay}>
            <Image source={logo} style={styles.logoIcon} resizeMode="contain" />
          </View>

          {/* Touch/Mouse Overlay - Invisible layer to catch clicks */}
          <Pressable style={StyleSheet.absoluteFill} onPress={toggleControls} />

          {/* Controls Overlay (YouTube Style) */}
          {showControls && (
            <View style={styles.ytControlsContainer}>
              {/* Progress Bar (Full Width) */}
              {/* Progress Bar (Full Width & Interactive) */}
              <View
                style={styles.ytProgressBarContainer}
                onLayout={e => {
                  progressBarWidth.current = e.nativeEvent.layout.width;
                }}
                {...panResponder.panHandlers}
              >
                {/* Background Track (already set by container style, but let's ensure it has height/hitSlop) */}
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    height: 4,
                    backgroundColor: 'rgba(255,255,255,0.3)',
                    borderRadius: 2,
                  }}
                />

                {/* Fill */}
                <View
                  style={[
                    styles.ytProgressBarFill,
                    {
                      width: `${
                        (isSeeking
                          ? seekValue
                          : progress.currentTime /
                            (progress.seekableDuration || 1)) * 100
                      }%`,
                    },
                  ]}
                />

                {/* Dot / Scrubber */}
                <View
                  style={[
                    styles.ytProgressBarDot,
                    {
                      left: `${
                        (isSeeking
                          ? seekValue
                          : progress.currentTime /
                            (progress.seekableDuration || 1)) * 100
                      }%`,
                    },
                  ]}
                />
              </View>

              <View style={styles.ytControlsRow}>
                <View style={styles.ytControlsLeft}>
                  <TouchableOpacity
                    style={styles.ytIconButton}
                    onPress={togglePlayPause}
                  >
                    <Text style={styles.ytIconText}>{paused ? '▶' : '⏸'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.ytIconButton}
                    onPress={playPrev}
                  >
                    <Text style={styles.ytIconTextSmall}>⏮</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.ytIconButton}
                    onPress={() => seek(-10)}
                  >
                    <Text style={styles.ytIconTextSmall}>⏪</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.ytIconButton}
                    onPress={() => seek(10)}
                  >
                    <Text style={styles.ytIconTextSmall}>⏩</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.ytIconButton}
                    onPress={playNext}
                  >
                    <Text style={styles.ytIconTextSmall}>⏭</Text>
                  </TouchableOpacity>

                  <View style={styles.ytVolumeGroup}>
                    <TouchableOpacity onPress={() => changeVolume(-0.05)}>
                      <Text style={styles.ytVolumeIcon}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.ytVolumeIcon}>🔊</Text>
                    <TouchableOpacity onPress={() => changeVolume(0.05)}>
                      <Text style={styles.ytVolumeIcon}>+</Text>
                    </TouchableOpacity>
                    <Text style={styles.ytVolumeLevel}>
                      {Math.round(volume * 100)}%
                    </Text>
                  </View>

                  <View style={styles.ytTimeCapsule}>
                    <Text style={styles.ytTimeText}>
                      {formatTime(progress.currentTime)} /{' '}
                      {formatTime(progress.seekableDuration)}
                    </Text>
                  </View>
                </View>

                <View style={styles.ytControlsRight}>
                  <TouchableOpacity
                    style={styles.ytPlaylistButton}
                    onPress={() => {
                      setShowPlaylist(true);
                      resetControlsTimeout();
                    }}
                  >
                    <Text style={styles.ytPlaylistButtonText}>☰ LISTA</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {/* Playlist Sidebar */}
          {showPlaylist && (
            <View style={styles.playlistSidebar}>
              <View style={styles.playlistHeader}>
                <Text style={styles.playlistTitle}>Contenido</Text>
                <TouchableOpacity onPress={() => setShowPlaylist(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>
              <FlatList
                data={playlist}
                keyExtractor={(item, index) => index.toString()}
                renderItem={({ item, index }) => (
                  <TouchableOpacity
                    style={[
                      styles.playlistItem,
                      index === currentIndex && styles.playlistItemActive,
                    ]}
                    onPress={() => selectVideo(index)}
                  >
                    <Text
                      style={[
                        styles.playlistItemText,
                        index === currentIndex && styles.playlistItemTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {index + 1}. {item.name}
                    </Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          )}
        </>
      ) : (
        // Estado "Sin Contenido" / "No Content"
        // Este View se renderiza cuando no hay video
        // Si hay música (musicContent), NO mostramos "Sin contenido" porque el MusicPlayerView toma el control
        !musicContent && (
          <View style={styles.noContentContainer}>
            <View style={styles.card}>
              <View style={styles.iconCircle}>
                <Text style={styles.tvIcon}>📺</Text>
              </View>
              <Text style={styles.title}>Sin contenido asignado</Text>
              <Text style={styles.subtitle}>
                El dispositivo{' '}
                <Text style={styles.highlight}>{deviceName}</Text> no tiene
                carpetas asignadas.
              </Text>
              <Text style={styles.footer}>
                Un administrador debe asignar carpetas desde el panel de
                control.
              </Text>
              <View style={{ marginTop: 20 }}>
                <Text style={{ color: 'gray', fontSize: 12 }}>
                  Device ID: {deviceCode}
                </Text>

                {/* DEBUG INFO */}
                {apiError && (
                  <Text
                    style={{
                      color: 'red',
                      fontSize: 12,
                      marginTop: 5,
                      textAlign: 'center',
                    }}
                  >
                    Error: {apiError}
                  </Text>
                )}

                <Text
                  style={{
                    color: 'yellow',
                    fontSize: 10,
                    marginTop: 5,
                    textAlign: 'center',
                  }}
                >
                  Server: Folders={serverDebug?.folders_assigned ?? '?'} V=
                  {serverDebug?.playlist_count ?? '?'} M=
                  {serverDebug?.music_count ?? '?'}
                  {'\n'}
                  Client: V={playlist.length} M={musicPlaylist.length}
                  {'\n'}
                  URL: {BASE_URL}
                </Text>
              </View>
            </View>
          </View>
        )
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  video: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
    backgroundColor: '#000',
  },
  logoOverlay: {
    position: 'absolute',
    top: 30,
    right: 30,
    opacity: 0.4, // Discrete
  },
  logoIcon: {
    width: 40, // Even smaller as requested
    height: 20,
  },
  noContentContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
    zIndex: 10, // Asegurar que esté por encima si hubiera intersección
  },
  card: {
    padding: 30,
    backgroundColor: '#111827',
    borderRadius: 12,
    alignItems: 'center',
    maxWidth: 500,
    borderWidth: 1,
    borderColor: '#374151',
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(234, 179, 8, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  tvIcon: {
    fontSize: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#9ca3af',
    textAlign: 'center',
    marginBottom: 20,
  },
  highlight: {
    color: 'white',
    fontWeight: 'bold',
  },
  footer: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
  },
  overlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 5,
    borderRadius: 4,
  },
  overlayText: {
    color: 'white',
    fontSize: 12,
  },
  ytControlsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 20,
    paddingHorizontal: 40,
    backgroundColor: 'rgba(0,0,0,0.3)', // Even more subtle
  },
  ytProgressBarContainer: {
    height: 30, // Taller touch area
    justifyContent: 'center', // Center the line vertically
    width: '100%',
    marginBottom: 5,
    zIndex: 20, // Ensure it's above other controls
  },
  ytProgressBarFill: {
    height: 4, // Visually thin
    backgroundColor: '#FF0000',
    position: 'absolute',
    left: 0,
    borderRadius: 2,
  },
  ytProgressBarDot: {
    position: 'absolute',
    width: 16, // Larger touch target
    height: 16,
    borderRadius: 4,
    backgroundColor: '#FF0000',
    marginLeft: -4,
  },
  ytControlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ytControlsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ytControlsRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ytIconButton: {
    marginRight: 15,
    padding: 5,
  },
  ytIconText: {
    color: 'white',
    fontSize: 22, // Smaller
  },
  ytIconTextSmall: {
    color: 'white',
    fontSize: 18, // Smaller
  },
  ytVolumeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginRight: 15,
  },
  ytVolumeIcon: {
    color: 'white',
    fontSize: 14,
    paddingHorizontal: 6,
  },
  ytVolumeLevel: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
    marginLeft: 3,
    minWidth: 30,
  },
  ytTimeCapsule: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  ytTimeText: {
    color: 'white',
    fontSize: 12,
    fontFamily: 'monospace',
  },
  ytPlaylistButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 15,
    paddingHorizontal: 15,
    paddingVertical: 6,
  },
  ytPlaylistButtonText: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
  },
  playlistSidebar: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 350,
    backgroundColor: 'rgba(15, 23, 42, 0.98)',
    padding: 25,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.1)',
  },
  playlistHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  playlistTitle: {
    color: 'white',
    fontSize: 22,
    fontWeight: 'bold',
  },
  closeButton: {
    color: '#94A3B8',
    fontSize: 28,
  },
  playlistItem: {
    padding: 18,
    borderRadius: 12,
    marginBottom: 10,
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
  },
  playlistItemActive: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.5)',
  },
  playlistItemText: {
    color: '#94A3B8',
    fontSize: 15,
  },
  playlistItemTextActive: {
    color: 'white',
    fontWeight: 'bold',
  },
});

export default PlayerScreen;
