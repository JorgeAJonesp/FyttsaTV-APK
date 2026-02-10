import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = {
  DEVICE_CODE: 'fyttsa_device_code',
  DEVICE_NAME: 'fyttsa_device_name',
};

export const StorageService = {
  // Guardar datos del dispositivo
  saveDeviceData: async (deviceCode: string, deviceName: string) => {
    try {
      await AsyncStorage.multiSet([
        [KEYS.DEVICE_CODE, deviceCode],
        [KEYS.DEVICE_NAME, deviceName],
      ]);
    } catch (error) {
      console.error('Error saving device data:', error);
    }
  },

  // Obtener deviceCode
  getDeviceCode: async (): Promise<string | null> => {
    try {
      return await AsyncStorage.getItem(KEYS.DEVICE_CODE);
    } catch (error) {
      console.error('Error getting device code:', error);
      return null;
    }
  },

  // Obtener deviceName
  getDeviceName: async (): Promise<string | null> => {
    try {
      return await AsyncStorage.getItem(KEYS.DEVICE_NAME);
    } catch (error) {
      console.error('Error getting device name:', error);
      return null;
    }
  },

  // Limpiar datos (reset/unpair)
  clearDeviceData: async () => {
    try {
      await AsyncStorage.multiRemove([KEYS.DEVICE_CODE, KEYS.DEVICE_NAME]);
    } catch (error) {
      console.error('Error clearing device data:', error);
    }
  },
};
