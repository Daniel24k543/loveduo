import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { View, Text, StyleSheet, TouchableOpacity, Linking, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function HelpScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.title}>Ayuda</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.h2}>Cómo usar las salas</Text>
        <Text style={styles.p}>
          1. Crea una sala y comparte el código con tu pareja.
        </Text>
        <Text style={styles.p}>
          2. Pinta en la pizarra; los cambios se sincronizan en tiempo real.
        </Text>
        <Text style={styles.p}>
          3. Para mostrar la pizarra fuera de la app, instala el widget desde la pantalla de Ajustes.
        </Text>

        <Text style={styles.h2}>FAQ</Text>
        <Text style={styles.p}>¿No ves el widget? Asegúrate de tener una versión nativa instalada (no funciona en Expo Go).</Text>

        <TouchableOpacity style={styles.link} onPress={() => Linking.openURL('mailto:soporte@duolove.app')}>
          <Text style={styles.linkText}>Contactar soporte</Text>
        </TouchableOpacity>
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
  link: { marginTop: 16, padding: 12, backgroundColor: '#FFEEF8', borderRadius: 8, alignItems: 'center' },
  linkText: { color: '#D81B60', fontWeight: '600' },
});
