import AsyncStorage from '@react-native-async-storage/async-storage';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  getDoc,
  serverTimestamp,
  updateDoc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import Slider from '@react-native-community/slider';
import {
    ActivityIndicator,
    Alert,
    SafeAreaView,
    Share,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

import { auth, db } from '../firebaseConfig'; // <--- Importamos Auth y DB
// import { AdMobBanner } from 'expo-ads-admob';
import Constants from 'expo-constants';
let Notifications = null;
try {
  if (Constants?.appOwnership !== 'expo') {
    Notifications = require('expo-notifications');
  }
} catch (_e) {
  Notifications = null;
}

// Scáner: lo cargaremos dinámicamente cuando el usuario pida abrirlo.
// Esto evita que la variable se quede null si el módulo se instaló después de
// que el bundle inicial se generó.

// QR generator (defensivo). Si no está instalado, seguimos sin romper la app
let QRCodeSVG;
try {
  QRCodeSVG = require('react-native-qrcode-svg').default;
} catch (_e) {
  QRCodeSVG = null;
}
export default function ParejaModal() {
  const [isLoading, setIsLoading] = useState(true);
  const [roomID, setRoomID] = useState(null); // ID de la sala del usuario
  const [joinInputCode, setJoinInputCode] = useState(''); // Texto del input para unirse
  const [userName, setUserName] = useState('Tu pareja'); // Nombre del usuario
  const [pencilThickness, setPencilThickness] = useState(3); // Grosor del lápiz
  const [showThicknessBar, setShowThicknessBar] = useState(false); // Mostrar barra de grosor
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newRoomName, setNewRoomName] = useState('Mi Sala');
  
  const user = auth.currentUser; // Obtenemos el usuario actual

  // 1. Al cargar la pantalla, revisamos si el usuario ya está en una sala
  useEffect(() => {
    if (!user) {
      Alert.alert("Error", "No estás autenticado.");
      router.back(); // Si no hay usuario, cerramos el modal
      return;
    }
    // Guardamos un nombre (si es anónimo, usamos un placeholder)
    setUserName(user.displayName || 'Tu pareja');
    // Buscamos en Firestore una sala donde este usuario sea miembro
    const roomsRef = collection(db, 'rooms');
    getDocs(roomsRef).then(querySnapshot => {
      const userRooms = querySnapshot.docs.filter(doc => {
        const data = doc.data();
        return Array.isArray(data.members) && data.members.some(m => m.uid === user.uid);
      });
      if (userRooms.length > 0) {
        // ¡Encontrado! El usuario ya está en una sala
        const roomDoc = userRooms[0];
        setRoomID(roomDoc.id); // Guardamos el ID de la sala
      }
      setIsLoading(false);
    });
  }, [user]);

  // 1.b Listener en tiempo real: cuando estamos en una sala, escuchamos cambios
  useEffect(() => {
    if (!roomID) return;
    const roomRef = doc(db, 'rooms', roomID);
    // Suscripción en tiempo real
    const unsub = onSnapshot(roomRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (!data) return;
      const members = Array.isArray(data.members) ? data.members : [];
      // Si alguien nuevo se une, mostramos una notificación simple
      // Guardamos en window (o outer) el conteo previo en una ref simple
      if (typeof global.__lastMemberCount === 'undefined') global.__lastMemberCount = {};
      const prev = global.__lastMemberCount[roomID] || 0;
      if (members.length > prev) {
        // Encontramos los nuevos miembros (por uid)
        const newMembers = members.slice(prev);
        const who = newMembers.map(m => m.name || m.uid).join(', ');
        Alert.alert('Conexión', `${who} se ha conectado a la sala.`);
        // Si expo-notifications está disponible, programamos una notificación local
        try {
          if (Notifications) {
            Notifications.scheduleNotificationAsync({
              content: {
                title: 'Pareja conectada',
                body: `${who} se ha unido a la sala.`,
              },
              trigger: null,
            });
          }
        } catch (_err) {
          // no bloquear si falla
        }
      }
      global.__lastMemberCount[roomID] = members.length;
    }, (err) => {
      console.error('Error en listener de sala:', err);
    });

    return () => unsub();
  }, [roomID]);

  // 2. Lógica para CREAR una sala
  const handleCreateRoom = async (roomName) => {
    setIsLoading(true);
    try {
      console.log('Creando sala en Firestore...');
      // Generamos un código corto único para la sala (8 caracteres A-Z0-9)
      const generateRoomCode = (len = 8) => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let out = '';
        for (let i = 0; i < len; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
        return out;
      };

      // Intentamos obtener un código único (evitamos colisiones consultando existencias por doc id)
      let code;
      const maxAttempts = 8;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const candidate = generateRoomCode(8);
        const existing = await getDoc(doc(db, 'rooms', candidate));
        if (!existing.exists()) {
          code = candidate;
          break;
        }
      }
      if (!code) throw new Error('No se pudo generar un código único para la sala. Intenta de nuevo.');

      // Creamos el documento con ID = código (setDoc) para que sea fácil de compartir/unir
      await setDoc(doc(db, 'rooms', code), {
        code,
        name: roomName || 'Mi Sala',
        members: [{ uid: user.uid, name: user.displayName || 'Tu pareja' }],
        createdAt: serverTimestamp(),
      });

      // Creamos la pizarra predeterminada en la subcolección 'canvases'
      await addDoc(collection(db, 'rooms', code, 'canvases'), {
        name: 'Pizarra 1',
        createdAt: serverTimestamp(),
        isDefault: true,
      });

  console.log('Sala creada con código:', code);
  setRoomID(code);
  setShowCreateForm(false);
  setNewRoomName('Mi Sala');
      
      // Guardar roomID en AsyncStorage
      await AsyncStorage.setItem('@duolove_roomID', code);
      
      Alert.alert('¡Sala creada!', `Comparte este código con tu pareja: ${code}`);
      // Navegamos automáticamente a la pantalla de la pizarra, pasando el roomID
      router.replace({ pathname: '/(tabs)', params: { roomID: code } });
    } catch (error) {
      console.error('Error al crear la sala o la pizarra:', error);
      Alert.alert('Error', 'No se pudo crear la sala o la pizarra.');
    }
    setIsLoading(false);
  };

  // 3. Lógica para UNIRSE a una sala
  const handleJoinRoom = async () => {
    if (joinInputCode.trim() === '') {
      Alert.alert("Error", "El código no puede estar vacío.");
      return;
    }
    setIsLoading(true);
    try {
      const roomRef = doc(db, 'rooms', joinInputCode.trim());
      const roomSnap = await getDoc(roomRef);
      if (!roomSnap.exists()) {
        Alert.alert("Error", "No se encontró la sala. Verifica el código.");
        setIsLoading(false);
        return;
      }
      // Validación: data puede ser undefined
      const data = roomSnap.data();
      if (!data || !Array.isArray(data.members)) {
        Alert.alert("Error", "La sala no tiene miembros válidos.");
        setIsLoading(false);
        return;
      }
      let members = [...data.members];
      const idx = members.findIndex(m => m.uid === user.uid);
      if (idx >= 0) {
        members[idx].name = user.displayName || 'Tu pareja';
      } else {
        members.push({ uid: user.uid, name: user.displayName || 'Tu pareja' });
      }
      await updateDoc(roomRef, { members });
      setRoomID(joinInputCode.trim());
      
      // Guardar roomID en AsyncStorage
      await AsyncStorage.setItem('@duolove_roomID', joinInputCode.trim());
      
      Alert.alert("¡Éxito!", "Te has unido a la sala.");
      router.replace({ pathname: '/(tabs)', params: { roomID: joinInputCode.trim() } });
    } catch (error) {
      console.error("Error al unirse a la sala:", error);
      Alert.alert("Error", "No se encontró la sala o hubo un error.");
    }
    setIsLoading(false);
  };

  // Abrir escáner QR: en Expo Go algunos módulos nativos no están disponibles.
  // Evitamos hacer require del paquete aquí porque en Expo Go buscar el módulo
  // nativo causa el error "Cannot find native module 'ExpoBarCodeScanner'".
  // En su lugar mostramos instrucciones para crear un dev client o usar otro método.
  const openScanner = async () => {
    Alert.alert(
      'Escáner no soportado en Expo Go',
      'Para usar el escáner nativo debes ejecutar la app con un development build (dev client) o una build nativa.\n\nOpciones:\n• Usar `npx expo run:android` (requiere Android SDK)\n• Crear un dev client con EAS: `eas build --profile development --platform android` y luego instalarlo\n\nSi quieres, puedo ayudarte a generar un dev client. ¿Quieres que prepare los pasos?'
    );
  };

  // 4. Lógica para COMPARTIR (la que pediste)
  const handleShareRoom = async () => {
    const shareableLink = `https://duolove.app/join/${roomID}`; // (Usamos un dominio de ejemplo)
    
    try {
      await Share.share({
        message:
          `${userName} te invita a su sala en Duo Love! 💖\n\n` +
          `Únete con este enlace: ${shareableLink}\n\n` +
          `O usa este código en la app: ${roomID}`,
        title: '¡Únete a mi sala en Duo Love!'
      });
    } catch (error) {
      console.error(error.message);
    }
  };

  // --- Renderizado de la UI ---
  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#FF3B30" />
      </SafeAreaView>
    );
  }

  // Nota: la funcionalidad de escáner usa un alert/fallback en Expo Go
  // porque algunos módulos nativos como `expo-barcode-scanner` no están
  // disponibles en Expo Go. El botón "Escanear código QR" abre
  // `openScanner()` que explica cómo usar un dev client o build nativa.

  // Si el usuario NO está en una sala, mostramos opciones para crear/unirse
  if (!roomID) {
    return (
      <SafeAreaView style={styles.container}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#000" />
        </TouchableOpacity>

        {/* Ícono de lápiz para mostrar barra de grosor */}
        <TouchableOpacity style={styles.pencilIcon} onPress={() => setShowThicknessBar(!showThicknessBar)}>
          <FontAwesome name="pencil" size={28} color="#FF3B30" />
        </TouchableOpacity>
        {showThicknessBar && (
          <View style={styles.thicknessBarContainer}>
            <Text style={styles.label}>Grosor del lápiz: {pencilThickness}</Text>
            <Slider
              style={{ width: 200, height: 40 }}
              minimumValue={1}
              maximumValue={20}
              step={1}
              value={pencilThickness}
              minimumTrackTintColor="#FF3B30"
              maximumTrackTintColor="#CCC"
              thumbTintColor="#FF3B30"
              onValueChange={setPencilThickness}
            />
          </View>
        )}

        <Text style={styles.title}>Crear sala</Text>

        <Text style={styles.label}>O únete con un código</Text>
        <TextInput
          style={styles.input}
          placeholder="Pega el código de tu pareja aquí"
          placeholderTextColor="#999"
          value={joinInputCode}
          onChangeText={setJoinInputCode}
          autoCapitalize="none"
        />
        <TouchableOpacity style={styles.button} onPress={handleJoinRoom}>
          <Text style={styles.buttonText}>Únete</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.scannerButton} onPress={openScanner}>
          <Text style={styles.scannerButtonText}>Escanear código QR</Text>
        </TouchableOpacity>

          <Text style={styles.orText}>o</Text>

          {/* Mostrar formulario de creación sólo cuando se solicita */}
          {!showCreateForm ? (
            <TouchableOpacity style={styles.buttonSecondary} onPress={() => setShowCreateForm(true)}>
              <Text style={styles.buttonSecondaryText}>Crea una sala nueva</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: '100%' }}>
              <Text style={styles.label}>Nombre de la sala</Text>
              <TextInput
                style={styles.input}
                placeholder="Nombre de la sala"
                value={newRoomName}
                onChangeText={setNewRoomName}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <TouchableOpacity style={[styles.buttonSecondary, { flex: 1, marginRight: 8 }]} onPress={() => setShowCreateForm(false)}>
                  <Text style={styles.buttonSecondaryText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, { flex: 1, marginLeft: 8 }]} onPress={() => handleCreateRoom(newRoomName)} disabled={isLoading}>
                  <Text style={styles.buttonText}>{isLoading ? 'Creando...' : 'Crear Sala'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
      </SafeAreaView>
    );
  }

  // Si el usuario YA está en una sala, mostramos su código e info
  // Función para salir de la sala
  const handleLeaveRoom = async () => {
    if (!roomID || !user) return;
    try {
      const roomRef = doc(db, 'rooms', roomID);
      // Leemos la sala y filtramos members por uid para remover robustamente
      const roomSnap = await getDoc(roomRef);
      if (roomSnap.exists()) {
        const data = roomSnap.data();
        const members = Array.isArray(data.members) ? data.members : [];
        const newMembers = members.filter(m => m.uid !== user.uid);
        await updateDoc(roomRef, { members: newMembers });
      }
      
      // Limpiar AsyncStorage
      await AsyncStorage.removeItem('@duolove_roomID');
      
      setRoomID(null);
      Alert.alert('Has salido de la sala');
  // No navegamos, solo limpiamos el estado para mostrar la pantalla de crear/unirse
    } catch (_error) {
      console.error('Error al salir de la sala:', _error);
      Alert.alert('Error', 'No se pudo salir de la sala.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Ionicons name="chevron-back" size={28} color="#000" />
      </TouchableOpacity>

      {/* Ícono de lápiz para mostrar barra de grosor */}
      <TouchableOpacity style={styles.pencilIcon} onPress={() => setShowThicknessBar(!showThicknessBar)}>
        <FontAwesome name="pencil" size={28} color="#FF3B30" />
      </TouchableOpacity>
      {showThicknessBar && (
        <View style={styles.thicknessBarContainer}>
          <Text style={styles.label}>Grosor del lápiz: {pencilThickness}</Text>
          <Slider
            style={{ width: 200, height: 40 }}
            minimumValue={1}
            maximumValue={20}
            step={1}
            value={pencilThickness}
            minimumTrackTintColor="#FF3B30"
            maximumTrackTintColor="#CCC"
            thumbTintColor="#FF3B30"
            onValueChange={setPencilThickness}
          />
        </View>
      )}

      <Text style={styles.title}>Crear sala</Text>

      <Text style={styles.label}>Tu código de sala:</Text>
      <Text style={styles.code}>{roomID}</Text>

      {/* QR visual para que otro dispositivo lo escanee */}
      {QRCodeSVG ? (
        <View style={styles.qrContainer}>
          <QRCodeSVG
            value={`https://duolove.app/join/${roomID}`}
            size={200}
          />
        </View>
      ) : (
        <Text style={{ color: '#999', marginTop: 12 }}>Instala `react-native-qrcode-svg` para ver el QR aquí.</Text>
      )}

      <Text style={styles.label}>Comparte tu enlace</Text>
      <View style={styles.linkContainer}>
        <TextInput
          style={styles.linkInput}
          value={`duolove.app/join/${roomID}`}
          editable={false} // Hacemos que no se pueda editar
        />
        <TouchableOpacity style={styles.sendButton} onPress={handleShareRoom} disabled={isLoading}>
          <FontAwesome name="send" size={20} color="white" />
        </TouchableOpacity>
      </View>

      {/* Botón para abrir el escáner también desde la vista de sala (por si quieres escanear otro código) */}
      <TouchableOpacity style={styles.scannerButton} onPress={openScanner}>
        <Text style={styles.scannerButtonText}>Escanear código QR</Text>
      </TouchableOpacity>

      {/* Botón para salir de la sala */}
      <TouchableOpacity style={[styles.button, { backgroundColor: '#888' }, isLoading && styles.buttonDisabled]} onPress={handleLeaveRoom} disabled={isLoading}>
        <Text style={styles.buttonText}>Salir de la sala</Text>
      </TouchableOpacity>

      {/* Nueva opción para ingresar el código de sala de la otra persona */}
      <Text style={styles.label}>¿Tienes el código de sala de otra persona?</Text>
      <TextInput
        style={styles.input}
        placeholder="Código de sala de tu pareja"
        placeholderTextColor="#999"
        value={joinInputCode}
        onChangeText={setJoinInputCode}
        autoCapitalize="none"
      />
      <TouchableOpacity style={[styles.button, isLoading && styles.buttonDisabled]} onPress={handleJoinRoom} disabled={isLoading}>
        <Text style={styles.buttonText}>{isLoading ? 'Procesando...' : 'Unirse'}</Text>
      </TouchableOpacity>

      {/* Banner de AdMob al final (desactivado temporalmente) */}
      {false && (
        <View style={{marginTop: 20}}>
          {/*
          <AdMobBanner
            bannerSize="smartBannerPortrait"
            adUnitID="ca-app-pub-6887015448861752/3026828056"
            servePersonalizedAds
            onDidFailToReceiveAdWithError={error => console.log(error)}
          />
          */}
        </View>
      )}
    </SafeAreaView>
  );
}

// --- ESTILOS ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF',
    padding: 20,
    alignItems: 'center',
    paddingTop: 40,
  },
  backButton: {
    position: 'absolute',
    top: 50,
    left: 15,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 40,
  },
  label: {
    fontSize: 16,
    color: '#555',
    alignSelf: 'flex-start',
    marginBottom: 10,
    marginTop: 20,
  },
  code: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#000',
    backgroundColor: '#F0F0F0',
    padding: 15,
    borderRadius: 10,
    textAlign: 'center',
    width: '100%',
  },
  linkContainer: {
    flexDirection: 'row',
    width: '100%',
  },
  linkInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CCC',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
    color: '#000',
    backgroundColor: '#F5F5F5',
  },
  sendButton: {
    backgroundColor: '#FF3B30', // Rojo
    borderRadius: 10,
    padding: 15,
    marginLeft: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#CCC',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
    marginBottom: 20,
  },
  button: {
    width: '100%',
    backgroundColor: '#FF3B30', // Rojo
    padding: 18,
    borderRadius: 30,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  orText: {
    fontSize: 16,
    color: '#888',
    marginVertical: 20,
  },
  buttonSecondary: {
    width: '100%',
    backgroundColor: '#F0F0F0',
    padding: 18,
    borderRadius: 30,
    alignItems: 'center',
  },
  buttonSecondaryText: {
    color: '#333',
    fontSize: 18,
    fontWeight: 'bold',
  },
  scannerButton: {
    width: '100%',
    backgroundColor: '#6C5CE7',
    padding: 14,
    borderRadius: 18,
    alignItems: 'center',
    marginTop: 12,
  },
  scannerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  qrContainer: {
    marginTop: 16,
    marginBottom: 8,
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pencilIcon: {
    position: 'absolute',
    top: 10,
    right: 20,
    zIndex: 10,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 6,
    elevation: 2
  },
  thicknessBarContainer: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4
  },
});