import { router } from 'expo-router';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { ImageBackground, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { db } from '../firebaseConfig';

type Props = {
  roomID: string | null;
};

export default function WidgetPreview({ roomID }: Props) {
  const [canvasId, setCanvasId] = useState<string | null>(null);
  const [canvasName, setCanvasName] = useState<string>('');
  const [backgroundUrl, setBackgroundUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!roomID) return;
    const canvasesRef = collection(db, 'rooms', roomID, 'canvases');
    // Escuchar la lista de pizarras
    const unsub = onSnapshot(canvasesRef, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (docs.length === 0) {
        setCanvasId(null);
        setCanvasName('Sin pizarra');
        setBackgroundUrl(undefined);
        return;
      }
      const first = docs[0];
      setCanvasId(first.id as string);
      setCanvasName((first as any).name || 'Pizarra');
    });
    return () => unsub();
  }, [roomID]);

  useEffect(() => {
    if (!roomID || !canvasId) return;
    const canvasDocRef = doc(db, 'rooms', roomID, 'canvases', canvasId);
    const unsub = onSnapshot(canvasDocRef, (d) => {
      const data: any = d.data();
      setBackgroundUrl(data?.backgroundImageUrl);
      // use functional update to avoid depending on outer `canvasName` value
      setCanvasName(prev => data?.name || prev);
    });
    return () => unsub();
  }, [roomID, canvasId]);

  if (!roomID) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mini pizarra</Text>
      <TouchableOpacity
        style={styles.preview}
        onPress={() => {
          router.push({ pathname: '/(tabs)', params: { roomID } });
        }}
      >
        {backgroundUrl ? (
          <ImageBackground source={{ uri: backgroundUrl }} style={styles.image} />
        ) : (
          <View style={styles.placeholder}><Text style={styles.placeholderText}>{canvasName}</Text></View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginRight: 6,
  },
  title: {
    fontSize: 12,
    color: '#666',
    marginBottom: 6,
  },
  preview: {
    width: 84,
    height: 56,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#EEE',
    elevation: 2,
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
  },
  placeholderText: {
    color: '#999',
    fontSize: 12,
    textAlign: 'center',
  },
});
