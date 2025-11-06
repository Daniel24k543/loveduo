// ¡Esta línea se queda! Debe estar primero.
import 'react-native-gesture-handler';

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

        {/* 3. La app principal (el lienzo) */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        
        {/* 4. Los modales (Ajustes y Pareja) */}
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Ajustes' }} />
        <Stack.Screen name="pareja" options={{ presentation: 'modal', headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}