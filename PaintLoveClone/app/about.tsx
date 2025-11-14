import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import appJson from '../app.json';

export default function AboutScreen() {
  const version = appJson?.expo?.version || '1.0.0';
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.title}>Acerca de</Text>
        <View style={{ width: 24 }} />
      </View>
      <View style={styles.content}>
        <Text style={styles.h1}>DuoLove</Text>
        <Text style={styles.p}>Edición Navideña 2025</Text>
        <Text style={styles.p}>Versión {version}</Text>
        <Text style={styles.p}>Hecho con ❤️ por el equipo.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '700', color: '#333' },
  content: { padding: 16 },
  h1: { fontSize: 24, fontWeight: '800', marginBottom: 8 },
  p: { fontSize: 14, color: '#444', marginBottom: 6 },
});
