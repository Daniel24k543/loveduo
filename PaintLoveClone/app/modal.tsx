import { FontAwesome5, Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { updateProfile } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { doc, updateDoc } from 'firebase/firestore';
import { deleteDoc } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { auth, db } from '../firebaseConfig';
// import { AdMobBanner } from 'expo-ads-admob';

export default function ModalScreen() {
  // Estado para miembros de la sala
  const [roomMembers, setRoomMembers] = useState<{uid: string, name: string}[]>([]);
  const [userName, setUserName] = useState('');
  const [roomID, setRoomID] = useState<string | null>(null);
  const user = auth.currentUser;

  // Cargar nombre y sala (sin cambios)
  useEffect(() => {
    if (user) {
      setUserName(user.displayName || 'Mi nombre');
      const roomsRef = collection(db, 'rooms');
      getDocs(roomsRef).then(querySnapshot => {
        const userRooms = querySnapshot.docs.filter(doc => {
          const data = doc.data();
          return Array.isArray(data.members) && data.members.some(m => m.uid === user.uid);
        });
        if (userRooms.length > 0) {
          const roomDoc = userRooms[0];
          setRoomID(roomDoc.id);
          const data = roomDoc.data();
          if (data && Array.isArray(data.members) && typeof data.members[0] === 'object') {
            setRoomMembers(data.members);
          } else if (data && Array.isArray(data.members)) {
            setRoomMembers(data.members.map((uid: string) => ({ uid, name: uid })));
          } else {
            setRoomMembers([]);
          }
        }
      });
    }
  }, [user]);

  // Funciones (sin cambios)
  const handleUpdateName = () => {
    if (!user || userName.trim() === '') return;
    updateProfile(user, { displayName: userName.trim() })
      .then(async () => {
        if (roomID) {
          const roomRef = collection(db, 'rooms');
          const roomDocRef = doc(roomRef, roomID);
          const roomSnap = await getDocs(roomRef);
          let members: {uid: string, name: string}[] = [];
          roomSnap.forEach(roomDoc => {
            if (roomDoc.id === roomID) {
              const data = roomDoc.data();
              // Validación: data y data.members pueden ser undefined
              if (data && Array.isArray(data.members)) {
                members = data.members.map((m: any) =>
                  m.uid === user.uid ? { ...m, name: userName.trim() } : m
                );
              }
            }
          });
          if (members.length > 0) {
            await updateDoc(roomDocRef, { members });
            setRoomMembers(members);
          }
        }
        Alert.alert('¡Éxito!', 'Tu nombre se ha actualizado.');
      })
      .catch((error) => Alert.alert('Error', 'No se pudo actualizar tu nombre.'));
  };

  const handleLinkPress = (url: string) => Linking.openURL(url);
  
  const handleResetAccount = () => {
    Alert.alert(
      '¿Estás seguro?',
      'Esta acción borrará todos tus dibujos, textos e imágenes de la sala. ¿Deseas continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reiniciar', style: 'destructive', onPress: async () => {
            if (!roomID) return;
            try {
              // Eliminar todos los paths (dibujos)
              const pathsRef = collection(db, 'rooms', roomID, 'paths');
              const pathsSnap = await getDocs(pathsRef);
              pathsSnap.forEach(async (docu) => {
                await deleteDoc(doc(db, 'rooms', roomID, 'paths', docu.id));
              });

              // Eliminar todos los textos
              const textsRef = collection(db, 'rooms', roomID, 'texts');
              const textsSnap = await getDocs(textsRef);
              textsSnap.forEach(async (docu) => {
                await deleteDoc(doc(db, 'rooms', roomID, 'texts', docu.id));
              });

              // Eliminar imagen de fondo
              const roomDocRef = doc(db, 'rooms', roomID);
              await updateDoc(roomDocRef, { backgroundImageUrl: null });

              Alert.alert('¡Listo!', 'Todos tus datos han sido borrados.');
            } catch (err) {
              Alert.alert('Error', 'No se pudo borrar todo.');
            }
          }
        }
      ]
    );
  };
  
  // --- ¡NUEVA FUNCIÓN! ---
  // Muestra una alerta con instrucciones
  const handleInstallWidget = () => {
    Alert.alert(
      "Instalar Widget",
      "Para añadir el widget a tu pantalla de inicio:\n\n1. Sal de la app.\n2. Mantén presionado un espacio vacío en tu pantalla de inicio.\n3. Selecciona 'Widgets'.\n4. Busca 'Duo Love' en la lista y arrástralo a tu pantalla.",
      [{ text: '¡Entendido!' }]
    );
  };

  // Componente de Botón (sin cambios)
  const SettingButton = ({ icon, name, onPress, iconSet = 'Ionicons' }: { icon: string; name: string; onPress: () => void; iconSet?: string }) => {
    const IconComponent = { Ionicons, MaterialCommunityIcons, MaterialIcons, FontAwesome5 }[iconSet];
    return (
      <TouchableOpacity style={styles.button} onPress={onPress}>
        <IconComponent name={icon} size={22} color="#FF69B4" style={styles.icon} />
        <Text style={styles.buttonText}>{name}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      {/* Header (sin cambios) */}


      <ScrollView style={styles.scrollContainer}>
        {/* Input nombre (sin cambios) */}
        <TextInput
          style={styles.nameInput}
          value={userName}
          onChangeText={setUserName}
          placeholder="Tu nombre"
          onEndEditing={handleUpdateName} 
        />

        {/* --- Lista de Botones (con 'onPress' actualizado) --- */}
        <SettingButton
          icon="key-outline"
          name={roomID ? `Room-id: ${roomID.substring(0, 10)}...` : 'Sin sala'}
          onPress={() => {
            if (roomID) {
              Alert.alert('ID de la sala', roomID);
            } else {
              Alert.alert('Sin sala', 'No tienes ninguna sala activa.');
            }
          }}
        />
        <SettingButton
          icon="people-outline"
          name="Miembros de la sala"
          onPress={() => {
            if (roomMembers.length === 0) {
              Alert.alert('Miembros', 'No hay miembros conectados.');
            } else {
              Alert.alert('Miembros de la sala', roomMembers.map((m) => {
                // Si el campo name no es válido, muestra el nombre actual del usuario
                if (!m.name || typeof m.name !== 'string' || m.name === m.uid) {
                  return `• ${userName}`;
                }
                return `• ${m.name}`;
              }).join('\n'));
            }
          }}
        />

        {/* Nuevos botones solicitados: Ayuda, Privacidad, Acerca de */}
        <SettingButton
          icon="help-circle-outline"
          name="Ayuda"
          onPress={() => {
            // Navega a la pantalla interna de Ayuda
            try { router.push({ pathname: '/help' } as any); } catch (e) { handleLinkPress('https://duolove.example.com/help'); }
          }}
        />

        <SettingButton
          icon="shield-checkmark-outline"
          name="Privacidad"
          onPress={() => {
            // Navega a la pantalla interna de Privacidad
            try { router.push({ pathname: '/privacy' } as any); } catch (e) { handleLinkPress('https://duolove.example.com/privacy'); }
          }}
        />

        <SettingButton
          icon="information-circle-outline"
          name="Acerca de"
          onPress={() => {
            // Navega a la pantalla interna de Acerca de
            try { router.push({ pathname: '/about' } as any); } catch (e) { Alert.alert('Acerca de', 'DuoLove - Edición Navideña 2025\nVersión 1.0.0\n\nHecho con ❤️.'); }
          }}
        />

        
        {/* --- ¡BOTÓN ACTUALIZADO! --- */}
        <SettingButton
          iconSet="MaterialCommunityIcons"
          icon="widgets-outline"
          name="Instalar widget"
          onPress={handleInstallWidget} // <-- Llama a nuestra nueva función
        />
        
        <SettingButton
          icon="card-outline"
          name="Administrar suscripción"
          onPress={() => alert('Próximamente...')}
        />
        <SettingButton
          iconSet="FontAwesome5"
          icon="tiktok"
          name="TikTok"
          onPress={() => handleLinkPress('https://www.tiktok.com/@systecode')}
        />

        <SettingButton
          iconSet="MaterialCommunityIcons"
          icon="logout"
          name="Cerrar sesión"
          onPress={async () => {
            await auth.signOut();
            router.replace('/login');
          }}
        />

        {/* Ads (sin cambios) */}
        <View style={styles.adRemoveContainer}>
          <TouchableOpacity style={styles.adRemoveButton}>
            <MaterialIcons name="close" size={20} color="#E53935" />
            <Text style={styles.adRemoveText}>Quitar anuncios</Text>
          </TouchableOpacity>
        </View>
        {/* Banner de AdMob desactivado temporalmente */}
        {false && (
          <View style={styles.adBanner}>
            {/*
            <AdMobBanner
              bannerSize="smartBannerPortrait"
              adUnitID="ca-app-pub-6887015448861752/8697015180"
              servePersonalizedAds={true}
              onDidFailToReceiveAdWithError={error => console.log('Error AdMob:', error)}
            />
            */}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// --- ESTILOS (sin cambios) ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDF6FF', 
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  scrollContainer: {
    flex: 1,
  },
  nameInput: {
    backgroundColor: '#FFF',
    margin: 15,
    borderRadius: 15,
    padding: 18,
    fontSize: 18,
    fontWeight: '500',
    textAlign: 'center',
    color: '#333',
    borderWidth: 1,
    borderColor: '#F0E4F4',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F0E4F4',
  },
  icon: {
    marginRight: 20,
    width: 25, 
    textAlign: 'center', 
  },
  buttonText: {
    fontSize: 16,
    color: '#333',
  },
  adRemoveContainer: {
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 15,
  },
  adRemoveButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  adRemoveText: {
    fontSize: 16,
    color: '#E53935',
    marginLeft: 5,
  },
  adBanner: {
    height: 60,
    backgroundColor: '#E0E0E0',
    justifyContent: 'center',
    alignItems: 'center',
    margin: 15,
    borderRadius: 10,
  },
  adText: {
    color: '#777',
  },
});