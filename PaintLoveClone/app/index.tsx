import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, ImageBackground, StyleSheet } from 'react-native';
// --- ¡ARREGLO DE IMPORTACIÓN! ---
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

const splashImage = require('../assets/images/splash_background.png');

export default function SplashScreen() {

  useEffect(() => {
    checkAuthAndNavigate();
  }, []);

  const checkAuthAndNavigate = async () => {
    // Esperar un momento para mostrar el splash
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Verificar autenticación
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        // No hay usuario, ir a login
        router.replace('/login');
        return;
      }

      try {
        // Hay usuario autenticado, verificar si tiene sala guardada
        const savedRoomID = await AsyncStorage.getItem('@duolove_roomID');
        
        if (savedRoomID) {
          // Verificar que la sala existe y el usuario es miembro
          const roomRef = doc(db, 'rooms', savedRoomID);
          const roomSnap = await getDoc(roomRef);
          
          if (roomSnap.exists()) {
            const data = roomSnap.data();
            const members = Array.isArray(data.members) ? data.members : [];
            const isMember = members.some(m => m.uid === user.uid);
            
            if (isMember) {
              // Sala válida, ir a la pizarra
              router.replace({ pathname: '/(tabs)', params: { roomID: savedRoomID } });
              return;
            } else {
              // Ya no es miembro, limpiar
              await AsyncStorage.removeItem('@duolove_roomID');
            }
          } else {
            // Sala no existe, limpiar
            await AsyncStorage.removeItem('@duolove_roomID');
          }
        }
        
        // No hay sala válida, ir a home
        router.replace('/home');
      } catch (error) {
        console.error('Error checking room:', error);
        router.replace('/home');
      }
    });
  };

  return (
    <ImageBackground source={splashImage} style={styles.background}>
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#FFFFFF" style={styles.spinner} />
      </SafeAreaView> 
    </ImageBackground>
  );
}

// --- Estilos ---
const styles = StyleSheet.create({
  background: {
    flex: 1,
    resizeMode: 'cover', 
  },
  container: {
    flex: 1,
    justifyContent: 'flex-end', 
    alignItems: 'center', 
  },
  spinner: {
    marginBottom: 80, 
  }
});