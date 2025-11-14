// sin iconos en esta pantalla
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View, ImageBackground, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

// --- ¡NUEVAS IMPORTACIONES! ---
// no usamos credenciales de Google aquí
import { doc, setDoc, updateDoc } from 'firebase/firestore'; // <--- Para guardar el usuario y token
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth, db } from '../firebaseConfig'; // <--- ¡Importamos 'db'!
// Nota: expo-notifications debe ser instalado: `expo install expo-notifications`
import Constants from 'expo-constants';
let Notifications = null;
  try {
    if (Constants?.appOwnership !== 'expo') {
      Notifications = require('expo-notifications');
    }
  } catch (_e) {
    Notifications = null;
  }


export default function LoginScreen() {

  // no usamos modal: mostramos login/registro en la misma pantalla
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  // Función para guardar datos del usuario en Firestore
  const updateUserProfileInFirestore = async (user) => {
    const userRef = doc(db, 'users', user.uid);
    await setDoc(userRef, {
      displayName: user.displayName || 'Invitado',
      email: user.email || '',
      uid: user.uid,
    }, { merge: true }); // 'merge: true' evita sobrescribir datos
    // Intentamos registrar token de notificaciones si existe
    try {
      if (Notifications && auth.currentUser) {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          if (status !== 'granted') return;
        }
        const tokenData = await Notifications.getExpoPushTokenAsync();
        const token = tokenData?.data || tokenData;
        await updateDoc(userRef, { expoPushToken: token });
      }
    } catch (_e) {
          console.warn('No se pudo registrar token de notificaciones');
        }
  };

  // ya no hay modal

  // Register with email/password
  const handleRegisterWithEmail = async () => {
    // Normalizar y validar
    const e = (email || '').trim().toLowerCase();
    const p = (password || '');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!e || !emailRegex.test(e)) {
      Alert.alert('Email inválido', 'Introduce una dirección de correo electrónico válida.');
      return;
    }
    if (!p || p.length < 6) {
      Alert.alert('Contraseña débil', 'La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, e, p);
      const user = userCredential.user;
      await updateUserProfileInFirestore(user);
      Alert.alert('Registrado', 'Te has registrado correctamente.');
      router.replace('/home');
    } catch (err) {
      // Log técnico para debugging
      console.error('Error al registrar:', err);
      // Mensaje amigable al usuario independientemente del motivo (network, firebase, etc.)
      Alert.alert('Datos incorrectos', 'Datos incorrectos. Revisa tus credenciales y conexión.');
    }
  };

  // Login with email/password
  const handleLoginWithEmail = async () => {
    // Normalizar y validar
    const e = (email || '').trim().toLowerCase();
    const p = (password || '');
    if (!e) {
      Alert.alert('Email vacío', 'Introduce tu email.');
      return;
    }
    if (!p) {
      Alert.alert('Contraseña vacía', 'Introduce tu contraseña.');
      return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, e, p);
      const user = userCredential.user;
      await updateUserProfileInFirestore(user);
      Alert.alert('Acceso', 'Has iniciado sesión correctamente.');
      router.replace('/home');
    } catch (err) {
      // Log técnico para debugging
      console.error('Error al acceder:', err);
      // Mostrar mensaje genérico al usuario para evitar mensajes técnicos de Firebase
      Alert.alert('Datos incorrectos', 'Datos incorrectos. Revisa tus credenciales y conexión.');
    }
  };

  // Recuperar contraseña
  const handlePasswordReset = async () => {
    const e = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!e || !emailRegex.test(e)) {
      Alert.alert('Email inválido', 'Introduce una dirección de correo válida para recuperar la contraseña.');
      return;
    }
    try {
      // sendPasswordResetEmail necesita importarse
      await sendPasswordResetEmail(auth, e);
      Alert.alert('Correo enviado', 'Hemos enviado un enlace para restablecer tu contraseña. Revisa tu correo.');
    } catch (err) {
      console.error('Error al enviar reset:', err);
      const code = err?.code || '';
      if (code.includes('user-not-found')) {
        Alert.alert('Usuario no encontrado', 'No existe una cuenta con ese email.');
      } else if (code.includes('invalid-email')) {
        Alert.alert('Email inválido', 'Introduce una dirección de correo válida.');
      } else {
        Alert.alert('Error', err.message || 'No se pudo enviar el correo de recuperación.');
      }
    }
  };

  return (
    <>
    <ImageBackground
      source={{ uri: 'https://i.pinimg.com/736x/80/f6/5a/80f65a4867f39559e764669461cd24d0.jpg' }}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.overlay}>
        <SafeAreaView style={styles.container}>
          {/* --- Parte Superior (sin cambios) --- */}
          <View style={styles.topHalf}>
            <Text style={styles.title}>Duo Love</Text>
          </View>
          {/* --- Parte Inferior: tarjeta de login --- */}
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 20} style={{ flex: 1 }}>
            <View style={styles.centered}> 
              <View style={styles.card}>
                <TextInput value={email} onChangeText={setEmail} style={styles.cardInput} placeholder="Email" placeholderTextColor="#999" keyboardType="email-address" autoCapitalize="none"/>
                <TextInput value={password} onChangeText={setPassword} style={styles.cardInput} placeholder="Contraseña" placeholderTextColor="#999" secureTextEntry />

                {isRegistering ? (
                  <TouchableOpacity style={[styles.authButton, styles.register]} onPress={handleRegisterWithEmail} activeOpacity={0.85}>
                    <MaterialIcons name="person-add" size={20} color="#fff" style={styles.iconBtn} />
                    <Text style={styles.authButtonText}>Registrarse</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={[styles.authButton, styles.login]} onPress={handleLoginWithEmail} activeOpacity={0.85}>
                    <MaterialIcons name="login" size={20} color="#fff" style={styles.iconBtn} />
                    <Text style={styles.authButtonText}>Acceder</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity onPress={handlePasswordReset} style={styles.linkRow}>
                  <Text style={styles.linkText}>Recuperar contraseña</Text>
                </TouchableOpacity>

                <View style={styles.bottomLinks}>
                  {!isRegistering ? (
                    <>
                      <Text style={styles.hint}>¿No tienes cuenta? </Text>
                      <TouchableOpacity onPress={() => setIsRegistering(true)}>
                        <Text style={styles.switchText}>Regístrate</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <Text style={styles.hint}>¿Ya tienes una cuenta? </Text>
                      <TouchableOpacity onPress={() => setIsRegistering(false)}>
                        <Text style={styles.switchText}>Accede</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>

                <Text style={styles.legalText}>
                  Al continuar, aceptas nuestro
                  <Text style={styles.legalLink}> Términos de servicio</Text> y
                  <Text style={styles.legalLink}> política de privacidad</Text>
                </Text>
              </View>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
  </ImageBackground>

    {/* Modal de registro por email */}
    {/* ya no hay modal */}
    </>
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
    // backgroundColor: '#000000', // Quitamos el fondo negro
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)', // Overlay semitransparente para legibilidad
  },
  topHalf: {
    flex: 0,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  bottomHalf: {
    flex: 1,
    justifyContent: 'center', // Centrado vertical
    padding: 30,
    // Puedes ajustar el paddingTop si quieres que estén más arriba
    paddingTop: 0,
  },
  title: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 18,
    color: '#e5e5e5',
    textAlign: 'center',
  },
  loginLinkContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 15,
  },
  loginText: {
    color: '#e5e5e5', // Claro para fondo negro
  },
  loginLink: {
    color: '#fff', // Blanco y destacado
    fontWeight: 'bold',
    textDecorationLine: 'underline',
  },
  legalText: {
    color: '#777777',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 16,
  },
  legalLink: {
    color: '#C62828',
    textDecorationLine: 'underline',
  },
  /* Card & input styles */
  centered: { flexGrow: 1, justifyContent: 'flex-start', alignItems: 'center', padding: 18, paddingTop: 120 },
  card: {
    width: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
    marginBottom: 64,
  },
  
  cardInput: {
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F0E4F4',
  },
  linkRow: { alignSelf: 'center', marginTop: 6, marginBottom: 6 },
  linkText: { color: '#C62828', textDecorationLine: 'underline' },
  bottomLinks: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  hint: { color: '#9E9E9E' },
  switchText: { color: '#C62828', fontWeight: 'bold' },
  /* New auth button styles */
  authButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    marginBottom: 15,
    width: '100%',
    elevation: 3, // android shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  authButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  register: {
    backgroundColor: '#D81B60',
  },
  login: {
    backgroundColor: '#C62828',
  },
  iconBtn: {
    marginRight: 12,
  },
});