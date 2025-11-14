// ¡Esta línea se queda! Debe estar primero.
import 'react-native-gesture-handler';

import Constants from 'expo-constants';

let Notifications = null;
// Evita cargar expo-notifications en Expo Go (provoca errores de push removidos en SDK 53+)
try {
  if (Constants?.appOwnership !== 'expo') {
    // Solo requiere el módulo en builds o dev client
    // (en Expo Go, appOwnership === 'expo' y el módulo está limitado)
    // Si falla el require se captura y se ignora.
    // eslint-disable-next-line global-require
    Notifications = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  }
} catch (_e) {
  Notifications = null;
}

import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack>
        {/* --- ¡AQUÍ ESTÁ EL ARREGLO! --- */}
        {/* 1. Añadimos la pantalla de carga (Splash) */}
        <Stack.Screen name="index" options={{ headerShown: false }} />
        
        {/* 2. Añadimos la pantalla de Login */}
        <Stack.Screen name="login" options={{ headerShown: false }} />

        {/* 3. Añadimos la pantalla de Home (Landing) */}
        <Stack.Screen name="home" options={{ headerShown: false }} />

        {/* 4. La app principal (el lienzo) */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        
        {/* 5. Los modales (Ajustes y Pareja) */}
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Ajustes' }} />
        <Stack.Screen name="pareja" options={{ presentation: 'modal', headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}