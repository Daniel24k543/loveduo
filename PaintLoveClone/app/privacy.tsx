import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function PrivacyScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.title}>Privacidad</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.h2}>Política de Privacidad</Text>
        <Text style={styles.p}>
          Resumido: DuoLove guarda tu nombre, email y datos de sala en Firebase. Las imágenes de widget se suben a Firebase Storage.
        </Text>

        <Text style={styles.p}>
          No vendemos tus datos. Si quieres eliminar tu cuenta o datos, ve a 'Reiniciar cuenta' en Ajustes.
        </Text>

        <Text style={styles.h2}>Datos que recopilamos</Text>
        <Text style={styles.p}>• Email y displayName (para autenticarte)
          {'\n'}• Contenido de las salas (dibujos, textos, imágenes)</Text>

        <Text style={styles.h2}>Contacto</Text>
        <Text style={styles.p}>soporte@duolove.app</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '700', color: '#333' },
  content: { padding: 16 },
  h2: { fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  p: { fontSize: 14, color: '#444', marginBottom: 8 },
});
