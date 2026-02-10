import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Image,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { ApiService } from '../services/api';
import { StorageService } from '../services/storage';
import CoolLoader from '../components/CoolLoader';

// Define navigation types manually since we don't have the full type file yet
type RootStackParamList = {
  Pairing: undefined;
  Player: undefined;
};

const PairingScreen = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const [activationCode, setActivationCode] = useState<string>('');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [isPolling, setIsPolling] = useState(false);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Generar nuevo código
  const generateCode = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await ApiService.generateActivationCode();

      setActivationCode(data.activationCode);

      // Construir URL para el QR
      const baseUrl = 'https://fyttsatv.com';
      setQrUrl(`${baseUrl}/activate?code=${data.activationCode}`);

      setIsPolling(true);
    } catch (err: any) {
      setError('Error de conexión. Intente nuevamente.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Verificar si ya existe un dispositivo guardado
  useEffect(() => {
    // Restore logic with simple timeout for safety
    const timer = setTimeout(() => {
      const checkExisting = async () => {
        try {
          const deviceCode = await StorageService.getDeviceCode();
          if (deviceCode) {
            console.log('Device code exists, auto-navigating to Player...');
            navigation.reset({
              index: 0,
              routes: [{ name: 'Player' }],
            });
          } else {
            generateCode();
          }
        } catch (e) {
          console.error('Storage Error', e);
          generateCode();
        }
      };
      checkExisting();
    }, 1000);

    return () => clearTimeout(timer);
  }, [navigation, generateCode]);

  // Polling para verificar activación
  useEffect(() => {
    if (!isPolling || !activationCode) return;

    const poll = async () => {
      try {
        const data = await ApiService.checkActivationStatus(activationCode);

        if (data.activated && data.deviceCode) {
          // ¡Activado!
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          setIsPolling(false);

          await StorageService.saveDeviceData(
            data.deviceCode,
            data.deviceName || 'TV Device',
          );

          // DEBUG: DO NOT NAVIGATE YET to see if Player is the crash
          console.log('PAIRED! Should go to Player now.');
          // setActivationCode('PAIRED! - ' + data.deviceName);

          navigation.reset({
            index: 0,
            routes: [{ name: 'Player' }],
          });
        }
      } catch (err) {
        // Ignorar errores de red temporales en polling
        console.log('Polling error', err);
      }
    };

    pollIntervalRef.current = setInterval(poll, 2000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [isPolling, activationCode, navigation]);

  const logo = require('../assets/web-app-manifest-512x512.png');

  return (
    <View style={styles.container}>
      {/* Global Loader Overlay */}
      <CoolLoader visible={loading} text="Conectando..." />

      <View style={styles.header}>
        <Image source={logo} style={styles.logo} resizeMode="contain" />
        <Text style={styles.brandTitle}>Fyttsa TV</Text>
      </View>
      <View style={styles.content}>
        {/* Left Panel */}
        <View style={styles.leftPanel}>
          <Text style={styles.stepText}>1. Escanea el código QR</Text>
          <View style={styles.qrContainer}>
            {qrUrl ? (
              <QRCode
                value={qrUrl}
                size={250}
                color="black"
                backgroundColor="white"
                quietZone={10} // Padding blanco
              />
            ) : null}
          </View>
          <Text style={styles.subText}>o visita fyttsatv.com/activate</Text>
        </View>

        {/* Right Panel */}
        <View style={styles.rightPanel}>
          <Text style={styles.stepText}>2. Ingresa este código</Text>
          <View style={styles.codeContainer}>
            {/* Use dynamic activation code */}
            <Text style={styles.codeText}>{activationCode || '----'}</Text>
          </View>
          <View style={styles.statusContainer}>
            {/* Removed ActivityIndicator here since we have global loader */}
            <Text style={styles.statusText}>
              {isPolling ? 'Esperando activación...' : ''}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    width: 80,
    height: 80,
    marginRight: 20,
  },
  brandTitle: {
    color: 'white',
    fontSize: 48,
    fontWeight: 'bold',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: 40,
  },
  leftPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: 40,
  },
  rightPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 40,
    borderLeftWidth: 1,
    borderLeftColor: '#333',
  },
  qrContainer: {
    padding: 20,
    backgroundColor: 'white',
    borderRadius: 16,
    marginVertical: 20,
  },
  text: {
    color: 'white',
    fontSize: 18,
    marginTop: 10,
  },
  stepText: {
    color: '#ddd',
    fontSize: 24,
    marginBottom: 10,
  },
  subText: {
    color: '#888',
    fontSize: 16,
    marginTop: 10,
  },
  codeContainer: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 20,
    paddingHorizontal: 40,
    borderRadius: 12,
    marginVertical: 30,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  codeText: {
    color: 'white',
    fontSize: 60,
    fontWeight: 'bold',
    letterSpacing: 4,
    fontFamily: 'monospace',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    height: 30, // Fixed height to prevent jumps
  },
  statusText: {
    color: '#EAB308',
    fontSize: 18,
    marginLeft: 10,
  },
  errorText: {
    color: '#ef4444',
    fontSize: 20,
    marginBottom: 20,
  },
});

export default PairingScreen;
