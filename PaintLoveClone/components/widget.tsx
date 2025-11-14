import { router } from 'expo-router';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Svg, Path as SvgPath } from 'react-native-svg';
import { db } from '../firebaseConfig';

type Props = { roomID: string | null };

type PathPoint = { x: number; y: number };
type DrawPath = { path: PathPoint[]; color?: string; width?: number };

export default function Widget({ roomID }: Props) {
  const [canvasId, setCanvasId] = useState<string | null>(null);
  const [paths, setPaths] = useState<DrawPath[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!roomID) return;
    const canvasesRef = collection(db, 'rooms', roomID, 'canvases');
    const unsub = onSnapshot(canvasesRef, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (docs.length === 0) {
        setCanvasId(null);
        setPaths([]);
        return;
      }
      const first = docs[0];
      setCanvasId(first.id as string);
    });
    return () => unsub();
  }, [roomID]);

  // Listen to recent paths of the selected canvas
  useEffect(() => {
    if (!roomID || !canvasId) return;
    setLoading(true);
    const pathsRef = collection(db, 'rooms', roomID, 'canvases', canvasId, 'paths');
    const q = query(pathsRef, orderBy('createdAt', 'asc'), limit(200));
    const unsub = onSnapshot(q, (snap) => {
      const out: DrawPath[] = [];
      snap.forEach(d => {
        const data: any = d.data();
        if (Array.isArray(data.path)) out.push({ path: data.path, color: data.color || '#000', width: data.width || 3 });
      });
      setPaths(out);
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, [roomID, canvasId]);

  const miniSvg = useMemo(() => {
    if (!paths || paths.length === 0) return null;
    // Compute bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    paths.forEach(p => p.path.forEach(pt => {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }));
    if (!isFinite(minX)) return null;
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const viewW = 160; // larger viewBox for quality
    const viewH = Math.round((height / width) * viewW) || viewW;
    const scaleX = viewW / width;
    const scaleY = viewH / height;
    const scale = Math.min(scaleX, scaleY);

    const pathElements = paths.map((p, idx) => {
      if (!p.path || p.path.length === 0) return null;
      const d = p.path.map((pt, i) => {
        const x = Math.round((pt.x - minX) * scale);
        const y = Math.round((pt.y - minY) * scale);
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      }).join(' ');
      return { d, color: p.color || '#000', width: p.width || 3, key: `p-${idx}` };
    }).filter(Boolean) as { d: string; color: string; width: number; key: string }[];

    return { viewW, viewH, pathElements };
  }, [paths]);

  if (!roomID) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mini pizarra</Text>
      <TouchableOpacity
        style={styles.preview}
        onPress={() => router.push({ pathname: '/(tabs)', params: { roomID } })}
      >
        {loading && <ActivityIndicator style={{ flex: 1 }} />}
        {!loading && miniSvg ? (
          <Svg width="100%" height="100%" viewBox={`0 0 ${miniSvg.viewW} ${miniSvg.viewH}`} preserveAspectRatio="xMidYMid meet">
            {miniSvg.pathElements.map(pe => (
              <SvgPath key={pe.key} d={pe.d} stroke={pe.color} strokeWidth={Math.max(1, pe.width * 0.6)} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </Svg>
        ) : (
          <View style={styles.placeholder}><Text style={styles.placeholderText}>Sin trazos</Text></View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', marginRight: 8 },
  title: { fontSize: 12, color: '#666', marginBottom: 6 },
  preview: { width: 120, height: 72, borderRadius: 8, overflow: 'hidden', backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EEE', elevation: 2, justifyContent: 'center' },
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F5F5F5' },
  placeholderText: { color: '#999', fontSize: 12 },
});
