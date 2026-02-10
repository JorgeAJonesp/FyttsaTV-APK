import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
// import PairingScreen from './src/screens/PairingScreen'; // Discuss: Commented out for debugging
// import PlayerScreen from './src/screens/PlayerScreen'; // Discuss: Commented out for debugging
import PairingScreen from './src/screens/PairingScreen';
import PlayerScreen from './src/screens/PlayerScreen';
import CoolLoader from './src/components/CoolLoader';
import { StorageService } from './src/services/storage';

import { enableScreens } from 'react-native-screens';

// Disable native screens for debugging "Black Layer" issue
enableScreens(false);

const Stack = createNativeStackNavigator();

const App = (): React.JSX.Element => {
  const [initialRoute, setInitialRoute] = React.useState<string | null>(null);

  React.useEffect(() => {
    const checkAuth = async () => {
      try {
        const code = await StorageService.getDeviceCode();
        console.log('--- APP BOOTSTRAP: Device Code found? ---', code);
        if (code) {
          setInitialRoute('Player');
        } else {
          setInitialRoute('Pairing');
        }
      } catch (error) {
        console.error('Bootstrap error:', error);
        setInitialRoute('Pairing');
      }
    };
    checkAuth();
  }, []);

  if (!initialRoute) {
    return <CoolLoader visible={true} text="Iniciando..." />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerShown: false,
          animation: 'none',
        }}
      >
        <Stack.Screen name="Pairing" component={PairingScreen} />
        <Stack.Screen name="Player" component={PlayerScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default App;
