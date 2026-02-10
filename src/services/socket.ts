import { io, Socket } from 'socket.io-client';
import { AppState, AppStateStatus } from 'react-native';

const SOCKET_URL = 'https://fyttsatv.com:2083';

class SocketService {
  private socket: Socket | null = null;
  private deviceCode: string | null = null;
  private appStateSubscription: any;
  private listeners: { [event: string]: Function[] } = {};

  constructor() {
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);
  }

  // Inicializar conexión
  connect(deviceCode: string) {
    if (this.socket && this.socket.connected && this.deviceCode === deviceCode) {
      return; // Ya conectado
    }

    this.deviceCode = deviceCode;

    // Desconectar si existía anterior
    if (this.socket) {
      this.socket.disconnect();
    }

    console.log('[SocketService] Connecting with code:', deviceCode);
    
    this.socket = io(SOCKET_URL, {
      transports: ['websocket'],
      query: { deviceCode },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      timeout: 20000, // Increase timeout to 20s
    });

    this.bindEvents();
  }

  // Manejar eventos internos del socket
  private bindEvents() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('[SocketService] Connected:', this.socket?.id);
      
      // Identificar dispositivo ante el servidor para habilitar el Control Remoto (Protocolo FyttsaTV)
      if (this.deviceCode) {
        console.log('[SocketService] Authenticating device:', this.deviceCode);
        this.socket?.emit('device:authenticate', {
          deviceCode: this.deviceCode,
          appVersion: '1.0.0-apk'
        });
        
        // Reportar estado inicial
        this.emit('device:status', { 
          deviceCode: this.deviceCode, 
          status: 'online' 
        });
      }
      
      this.emitInternal('status', 'connected');
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[SocketService] Disconnected:', reason);
      this.emitInternal('status', 'disconnected');
    });

    this.socket.on('connect_error', (error) => {
      console.warn('[SocketService] Connection Error (Retrying...):', error.message);
    });

    // Escuchar cualquier evento y propagarlo
    this.socket.onAny((event, ...args) => {
      // console.log('[SocketService] Event received:', event, args);
      this.emitInternal(event, ...args);
    });
  }

  // Manejar cambio de estado de la app (Background/Foreground)
  handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      console.log('[SocketService] App active, checking connection...');
      if (this.socket && !this.socket.connected) {
        console.log('[SocketService] Socket disconnected, reconnecting...');
        this.socket.connect();
      }
    }
  };

  // Suscribirse a eventos
  on(event: string, callback: Function) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);

    // Si ya estamos conectados y se suscribe a status, notificar
    if (event === 'status' && this.socket?.connected) {
      callback('connected');
    }

    return () => this.off(event, callback);
  }

  off(event: string, callback: Function) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
  }

  // Emitir eventos a los suscriptores locales
  private emitInternal(event: string, ...args: any[]) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => cb(...args));
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  // Emitir al servidor
  emit(event: string, data: any) {
    if (this.socket) {
      this.socket.emit(event, data);
    }
  }
}

export const socketService = new SocketService();
