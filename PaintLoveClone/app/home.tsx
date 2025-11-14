import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ImageBackground, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';

export default function HomeScreen() {
  const [isLoading, setIsLoading] = useState(true);
  const [userName, setUserName] = useState('');

  useEffect(() => {
    checkExistingRoom();
  }, []);

  const checkExistingRoom = async () => {
    try {
      const user = auth.currentUser;
      if (!user) {
        router.replace('/login');
        return;
      }

      setUserName(user.displayName || 'Usuario');

      // Verificar si hay un roomID guardado en AsyncStorage
      const savedRoomID = await AsyncStorage.getItem('@duolove_roomID');
      
      if (savedRoomID) {
        // Verificar que la sala aún existe y el usuario es miembro
        const roomRef = doc(db, 'rooms', savedRoomID);
        const roomSnap = await getDoc(roomRef);
        
        if (roomSnap.exists()) {
          const data = roomSnap.data();
          const members = Array.isArray(data.members) ? data.members : [];
          const isMember = members.some(m => m.uid === user.uid);
          
          if (isMember) {
            // La sala es válida, ir directo a la pizarra
            router.replace({ pathname: '/(tabs)', params: { roomID: savedRoomID } });
            return;
          } else {
            // El usuario ya no es miembro, limpiar storage
            await AsyncStorage.removeItem('@duolove_roomID');
          }
        } else {
          // La sala ya no existe, limpiar storage
          await AsyncStorage.removeItem('@duolove_roomID');
        }
      }
      
      setIsLoading(false);
    } catch (error) {
      console.error('Error checking existing room:', error);
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF3B30" />
      </View>
    );
  }

  return (
    <ImageBackground
      source={{ uri: 'https://i.pinimg.com/736x/80/f6/5a/80f65a4867f39559e764669461cd24d0.jpg' }}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.overlay}>
        <SafeAreaView style={styles.container}>
          {/* Botón de configuración arriba a la derecha */}
          <View style={styles.topBar}>
            <View style={{ flex: 1 }} />
            <TouchableOpacity onPress={() => router.push('/modal')} style={styles.settingsButton}>
              <Ionicons name="settings-outline" size={28} color="#FFF" />
            </TouchableOpacity>
          </View>

          {/* Contenido central */}
          <View style={styles.content}>
            <View style={styles.heroSection}>
              <Text style={styles.logo}>❤️ DuoLove</Text>
              <Text style={styles.title}>Fortalece tu{'\n'}Amor</Text>
              <Text style={styles.subtitle}>con DuoLove</Text>
              <Text style={styles.description}>
                La aplicación diseñada para parejas que desean crear momentos inolvidables,
                compartir emociones y construir una relación más fuerte cada día.
              </Text>
            </View>

            {/* Botones de acción */}
            <View style={styles.actionsContainer}>
              <TouchableOpacity 
                style={[styles.button, styles.primaryButton]} 
                onPress={() => router.push('/pareja')}
                activeOpacity={0.85}
              >
                <Ionicons name="heart" size={24} color="#FFF" style={styles.buttonIcon} />
                <Text style={styles.primaryButtonText}>Comenzar Gratis</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.button, styles.secondaryButton]} 
                onPress={() => router.push('/pareja')}
                activeOpacity={0.85}
              >
                <Ionicons name="play-circle-outline" size={24} color="#FFF" style={styles.buttonIcon} />
                <Text style={styles.secondaryButtonText}>Ver Demo</Text>
              </TouchableOpacity>
            </View>

            {/* Mensaje de bienvenida personalizado */}
            {userName && (
              <Text style={styles.welcomeText}>
                ¡Hola, {userName}! 👋
              </Text>
            )}
          </View>
        </SafeAreaView>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  settingsButton: {
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  heroSection: {
    marginBottom: 50,
  },
  logo: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 20,
    textAlign: 'center',
  },
  title: {
    fontSize: 56,
    fontWeight: 'bold',
    color: '#6B5CE7',
    textAlign: 'center',
    lineHeight: 64,
  },
  subtitle: {
    fontSize: 56,
    fontWeight: 'bold',
    color: '#D81B60',
    textAlign: 'center',
    marginBottom: 20,
  },
  description: {
    fontSize: 16,
    color: '#FFF',
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 10,
  },
  actionsContainer: {
    gap: 16,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  primaryButton: {
    backgroundColor: '#6B5CE7',
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  buttonIcon: {
    marginRight: 10,
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  secondaryButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '600',
  },
  welcomeText: {
    marginTop: 30,
    fontSize: 18,
    color: '#FFF',
    textAlign: 'center',
    fontWeight: '600',
  },
});
