// Production URL
export const BASE_URL = 'https://fyttsatv.com';
// const BASE_URL = 'http://10.0.2.2:3000'; // Android Emulator -> Host Localhost
// const BASE_URL = 'http://localhost:3000'; // iOS Simulator

export const ApiService = {
  // Generar nuevo código de activación
  generateActivationCode: async () => {
    try {
      const response = await fetch(`${BASE_URL}/api/devices/activation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Error generating code');
      return data;
    } catch (error) {
      console.error('ApiService generateActivationCode error:', error);
      throw error;
    }
  },

  // Verificar estado de activación (Polling)
  checkActivationStatus: async (activationCode: string) => {
    try {
      const response = await fetch(`${BASE_URL}/api/devices/activation?code=${activationCode}`);
      const data = await response.json();
      return data;
    } catch (error) {
      console.error('ApiService checkActivationStatus error:', error);
      throw error;
    }
  },

  // Verificar si el dispositivo guardado sigue siendo válido
  validateDevice: async (deviceCode: string) => {
    try {
      const response = await fetch(`${BASE_URL}/api/devices/identify?code=${encodeURIComponent(deviceCode)}`);
      const data = await response.json();
      
      if (response.ok && data.device) {
        // Return folders too if available (for manual playlist construction)
        return { 
            isValid: true, 
            device: data.device,
            folders: data.folders || [],
            debug_info: data.debug_info 
        };
      }
      return { 
          isValid: false, 
          error: `Status: ${response.status} ${response.statusText}`,
          dataError: data?.error
      };
    } catch (error: any) {
      console.error('ApiService validateDevice error:', error);
      return { 
          isValid: false, 
          isOffline: true,
          error: error.message 
      }; 
    }
  },

  // Obtener archivos de una carpeta (Emergency Fix for Prod)
  getFiles: async (folderId: string) => {
      try {
          const response = await fetch(`${BASE_URL}/api/files?folderId=${folderId}`);
          if (!response.ok) return [];
          const data = await response.json();
          // The API returns { files: [], ... } or just [] depending on impl
          // Based on route.ts: return { files, total, hasMore }
          return data.files || [];
      } catch (error) {
          console.error("Error fetching files for folder", folderId, error);
          return [];
      }
  }
};
