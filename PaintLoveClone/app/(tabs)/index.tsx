import { FontAwesome, Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert, Animated, Image,
  ImageBackground, Keyboard, PanResponder, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View, NativeModules
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Widget from '../../components/widget';
import AsyncStorage from '@react-native-async-storage/async-storage';

import * as ImagePicker from 'expo-image-picker';
import { findNodeHandle, InteractionManager, UIManager } from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { Path, Svg } from 'react-native-svg';
import ViewShot, { captureRef } from 'react-native-view-shot';
import WheelColorPicker from 'react-native-wheel-color-picker';

// --- Importaciones de Firebase (¡con más funciones!) ---
import {
    addDoc,
    collection, // <--- ¡NUEVO! Para buscar el último trazo
    deleteDoc,
    doc,
    getDocs,
    limit,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
    writeBatch
} from 'firebase/firestore';
import {
    getDownloadURL,
    ref,
    uploadBytesResumable,
} from 'firebase/storage';
import { auth, db, storage } from '../../firebaseConfig';

// Lista de colores (sin cambios)
const COLORS = [
  '#000000', '#FF0000', '#0000FF', '#00FF00', '#FFFF00', '#FF00FF', '#00FFFF',
  '#FFA500', '#800080', '#FFFFFF',
];

export default function TabHomeScreen() {
  // ...existing code...
  // Recibe el parámetro roomID desde la navegación
  const params = useLocalSearchParams();
  const roomID = typeof params.roomID === 'string' ? params.roomID : null;
  // LOG para ver el roomID recibido
  useEffect(() => {
    console.log('Pantalla de pizarras - roomID recibido:', roomID);
    // Si no hay roomID, limpiar AsyncStorage y redirigir a home
    if (!roomID) {
      AsyncStorage.removeItem('@duolove_roomID').then(() => {
        console.log('AsyncStorage limpiado - redirigiendo a /home');
        router.replace('/home');
      }).catch(err => console.error('Error limpiando AsyncStorage:', err));
    }
  }, [roomID]);
  // Estado para mostrar el modal de colores
  const [showColorModal, setShowColorModal] = useState(false);
  const [showWheelPicker, setShowWheelPicker] = useState(false);
  const [customColor, setCustomColor] = useState<string>('');
  // --- Estados para textos múltiples ---
  const [inputText, setInputText] = useState('');
  // Estados para pizarras
  const [canvases, setCanvases] = useState<any[]>([]); // [{id, name}]
  const [selectedCanvas, setSelectedCanvas] = useState<string>('');
  // Escuchar pizarras
  useEffect(() => {
    if (!roomID) return;
    const canvasesRef = collection(db, 'rooms', roomID, 'canvases');
    let unsub: (() => void) | undefined;

    const createDefaultCanvas = async () => {
      try {
        const snapshot = await getDocs(canvasesRef);
        if (snapshot.empty) {
          const firstCanvas = await addDoc(canvasesRef, {
            name: 'Pizarra 1',
            createdAt: serverTimestamp(),
          });
          setSelectedCanvas(firstCanvas.id);
        }
      } catch (err) {
        Alert.alert('Error', 'No se pudo crear la pizarra predeterminada. Verifica tu conexión o permisos.');
      }
    };

    createDefaultCanvas();
    unsub = onSnapshot(canvasesRef, async (snap) => {
      const newCanvases: any[] = [];
      snap.forEach(doc => {
        const data = doc.data();
        newCanvases.push({ id: doc.id, name: data.name, isDefault: !!data.isDefault });
      });
      console.log('Pizarras encontradas en Firestore:', newCanvases);
      setCanvases(newCanvases);
      if (newCanvases.length === 0) {
        await createDefaultCanvas();
      } else if (!selectedCanvas) {
        setSelectedCanvas(newCanvases[0].id);
      }
    });
    return () => { if (unsub) unsub(); };
  }, [roomID]);

  // Crear nueva pizarra
  const handleAddCanvas = async () => {
    if (!roomID || canvases.length >= 5) return;
    const canvasesRef = collection(db, 'rooms', roomID, 'canvases');
    const newCanvas = await addDoc(canvasesRef, {
      name: `Pizarra ${canvases.length + 1}`,
      createdAt: serverTimestamp(),
    });
    setSelectedCanvas(newCanvas.id);
  };

  // Eliminar pizarra
  const handleDeleteCanvas = async (canvasId: string) => {
    if (!roomID) return;
    const canvas = canvases.find(c => c.id === canvasId);
    if (canvas?.isDefault) {
      Alert.alert('No permitido', 'No puedes eliminar la pizarra predeterminada.');
      return;
    }
    // Elimina la pizarra y sus subcolecciones (paths/texts)
    const canvasRef = doc(db, 'rooms', roomID, 'canvases', canvasId);
    // Eliminar paths
    const pathsRef = collection(db, 'rooms', roomID, 'canvases', canvasId, 'paths');
    const pathsSnap = await getDocs(pathsRef);
    const batch = writeBatch(db);
    pathsSnap.forEach(docu => batch.delete(docu.ref));
    // Eliminar texts
    const textsRef = collection(db, 'rooms', roomID, 'canvases', canvasId, 'texts');
    const textsSnap = await getDocs(textsRef);
    textsSnap.forEach(docu => batch.delete(docu.ref));
    // Eliminar la pizarra
    batch.delete(canvasRef);
    await batch.commit();
    // Selecciona otra pizarra si la actual fue eliminada
    setCanvases(prev => prev.filter(c => c.id !== canvasId));
    if (selectedCanvas === canvasId && canvases.length > 1) {
      const nextCanvas = canvases.find(c => c.id !== canvasId);
      setSelectedCanvas(nextCanvas ? nextCanvas.id : '');
    } else if (canvases.length === 1) {
      setSelectedCanvas('');
    }
  };
  // --- Estados para textos múltiples ---
  // (Declaraciones ya están al inicio del componente)
  type CanvasText = {
    id: string;
    text: string;
    fontSize: number;
    x: Animated.Value;
    y: Animated.Value;
    selected: boolean;
  };
  const [canvasTexts, setCanvasTexts] = useState<CanvasText[]>([]);
  // Sincronización de textos en Firestore
  useEffect(() => {
    if (!roomID || !selectedCanvas) return;
    const textsRef = collection(db, 'rooms', roomID, 'canvases', selectedCanvas, 'texts');
    const unsubscribeTexts = onSnapshot(textsRef, (snapshot) => {
      const newTexts: CanvasText[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        newTexts.push({
          id: doc.id,
          text: data.text,
          fontSize: data.fontSize,
          x: new Animated.Value(data.x || 0),
          y: new Animated.Value(data.y || 0),
          selected: false,
        });
      });
      setCanvasTexts(newTexts);
    });
    return () => unsubscribeTexts();
  }, [roomID, selectedCanvas]);

  // Añadir texto al canvas
  const handleAddTextToCanvas = async () => {
    if (inputText.trim() === '' || !roomID || !selectedCanvas) return;
    const textsRef = collection(db, 'rooms', roomID, 'canvases', selectedCanvas, 'texts');
    await addDoc(textsRef, {
      text: inputText,
      fontSize: 24,
      x: 0,
      y: 0,
      createdAt: serverTimestamp(),
    });
    setInputText('');
    Keyboard.dismiss();
  };

  // Seleccionar texto al tocarlo
  const handleTextPress = (id: string) => {
    setCanvasTexts(prev => prev.map(t => ({ ...t, selected: t.id === id })));
  };

  // Deseleccionar texto al tocar fuera
  const handleCanvasPress = () => {
    setCanvasTexts(prev => prev.map(t => ({ ...t, selected: false })));
  };

  // Eliminar texto
  const handleDeleteText = async (id: string) => {
    if (!roomID) return;
    const textRef = doc(db, 'rooms', roomID, 'texts', id);
    await deleteDoc(textRef);
  };

  // Cambiar tamaño de texto
  const handleChangeFontSize = async (id: string, delta: number) => {
    if (!roomID) return;
    const textRef = doc(db, 'rooms', roomID, 'texts', id);
    const textObj = canvasTexts.find(t => t.id === id);
    if (!textObj) return;
    const newSize = Math.max(12, Math.min(64, textObj.fontSize + delta));
    await updateDoc(textRef, { fontSize: newSize });
  };

  // PanResponder para cada texto
  const createPanResponder = (textObj: CanvasText) => {
    let lastX = 0;
    let lastY = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => textObj.selected,
      onPanResponderGrant: () => {
        textObj.x.setOffset(lastX);
        textObj.y.setOffset(lastY);
        textObj.x.setValue(0);
        textObj.y.setValue(0);
      },
      onPanResponderMove: (evt, gestureState) => {
        textObj.x.setValue(gestureState.dx);
        textObj.y.setValue(gestureState.dy);
      },
      onPanResponderRelease: async (evt, gestureState) => {
        lastX += gestureState.dx;
        lastY += gestureState.dy;
        textObj.x.flattenOffset();
        textObj.y.flattenOffset();
        // Actualiza la posición en Firestore
        // roomID debe estar declarado antes de este uso
        if (roomID) {
          const textRef = doc(db, 'rooms', roomID, 'texts', textObj.id);
          await updateDoc(textRef, {
            x: lastX,
            y: lastY,
          });
        }
      },
    });
  };
  // --- Estados (sin cambios) ---
  type PathPoint = { x: number; y: number };
  type DrawPath = { path: PathPoint[]; color: string; width: number };
  const [paths, setPaths] = useState<DrawPath[]>([]); 
  const [currentPath, setCurrentPath] = useState<PathPoint[]>([]); 
  const [selectedColor, setSelectedColor] = useState<string>(COLORS[0]);
  const [backgroundImage, setBackgroundImage] = useState<string | undefined>(undefined); 
  const [lineWidth, setLineWidth] = useState<number>(4); // Estado para el grosor
  const user = auth.currentUser; 
  const viewShotRef = React.useRef<any>(null);
  const [widgetUploadTimer, setWidgetUploadTimer] = useState<number | null>(null);
  const [captureResult, setCaptureResult] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  // --- Lógica de Dibujo (sin cambios) ---
  const createSvgPath = (points: PathPoint[]) => {
    if (points.length === 0) return "";
    let path = `M ${points[0].x} ${points[0].y}`;
  points.forEach((point: PathPoint) => {
      path += ` L ${point.x} ${point.y}`;
    });
    return path;
  };

  // --- Conectar y Escuchar la Sala (sin cambios) ---

  // Sincronizar trazos SOLO de la pizarra seleccionada
  useEffect(() => {
    if (!roomID || !selectedCanvas) return;
    // Escuchar fondo de la pizarra seleccionada
    const canvasDocRef = doc(db, 'rooms', roomID, 'canvases', selectedCanvas);
    const unsubscribeCanvas = onSnapshot(canvasDocRef, (docu) => {
      const data = docu.data();
      if (data && data.backgroundImageUrl) {
        setBackgroundImage(data.backgroundImageUrl);
      } else {
        setBackgroundImage(undefined);
      }
    });
    // Escuchar trazos de la pizarra seleccionada
    const pathsRef = collection(db, 'rooms', roomID, 'canvases', selectedCanvas, 'paths');
    const qPaths = query(pathsRef, orderBy('createdAt', 'asc'));
    const unsubscribePaths = onSnapshot(qPaths, (snapshot) => {
      const newPaths: DrawPath[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        newPaths.push({ path: data.path, color: data.color, width: data.width ?? 4 });
      });
      setPaths(newPaths);
    });
    return () => {
      unsubscribeCanvas();
      unsubscribePaths();
    };
  }, [roomID, selectedCanvas]);

  // Capturar y subir la imagen de la vista para el widget (debounced)
  useEffect(() => {
    if (!roomID) return;
    // Solo actuamos cuando hay trazos o background cambió
    if (widgetUploadTimer) {
      clearTimeout(widgetUploadTimer as any);
    }
    const id = setTimeout(async () => {
      try {
        if (!viewShotRef.current) return;
        // Wait until interactions/layout complete so the view has measured size
        // InteractionManager.runAfterInteractions can be a stub that accepts a callback
        // or a function that returns a Promise. Wrap it so both work.
        const runAfterInteractionsAsync = () => new Promise<void>((resolve) => {
          try {
            const ret = InteractionManager.runAfterInteractions(() => resolve());
            if (ret && typeof (ret as any).then === 'function') {
              // If it returned a thenable, also resolve when it resolves
              (ret as any).then(() => resolve());
            }
          } catch (e) {
            // Fallback: resolve to avoid blocking capture
            resolve();
          }
        });
        // Enter capture mode: simplify container styles to avoid problematic composition on Android
        try {
          setIsCapturing(true);
        } catch (e) {}
        await runAfterInteractionsAsync();
        // Small extra delay to allow final layout/animations to settle on Android devices
        await new Promise(resolve => setTimeout(resolve, 120));
        // Debug: inspect ref and native handle before capturing
        console.log('viewShotRef.current =', viewShotRef.current);
        const nativeHandle = findNodeHandle(viewShotRef.current);
        console.log('findNodeHandle(viewShotRef.current) =', nativeHandle);
        if (nativeHandle) {
          try {
            UIManager.measure(nativeHandle, (_x: number, _y: number, w: number, h: number, _px: number, _py: number) => {
              console.log('viewShot measured size', w, h);
            });
          } catch (e) {
            console.warn('UIManager.measure failed', e);
          }
        }

        // Primary capture attempt using the ViewShot instance
        let uri: string | undefined | null = null;
        try {
          uri = await viewShotRef.current.capture?.({ result: 'tmpfile', quality: 0.8, format: 'png' });
        } catch (e) {
          console.warn('Primary viewShot capture failed, will try fallback captureRef', e);
        }
        // Fallback: captureRef using the native handle if primary failed or returned falsy
        if (!uri) {
          try {
            // captureRef accepts the ref object directly; prefer that over node id
            uri = await captureRef(viewShotRef.current, { result: 'tmpfile', quality: 0.8, format: 'png' });
          } catch (e) {
            console.warn('Fallback captureRef also failed', e);
          }
        }
        // Additional fallback: try capturing by native handle (numeric id) in case the ref object
        // isn't the exact native node the module expects on some devices/versions.
        if (!uri && nativeHandle) {
          try {
            uri = await captureRef(nativeHandle, { result: 'tmpfile', quality: 0.8, format: 'png' });
            console.log('captureRef with nativeHandle succeeded:', uri);
          } catch (e) {
            console.warn('captureRef with nativeHandle failed', e);
          }
        }
        // leave capture mode (restore styles)
        try {
          setIsCapturing(false);
        } catch (e) {}
  if (!uri) return;
  // subir a Firebase Storage
  const resp = await fetch(uri);
  const blob = await resp.blob();

  // Normalize path to avoid leading/trailing or duplicate slashes
  const normalizePath = (p: string) => p.replace(/\\/g, '/').replace(/(^\/+)|(\/+$$)/g, '').replace(/\/+/g, '/');
  const widgetPath = `rooms/${roomID}/widget.png`;
  const safePath = normalizePath(widgetPath);
  console.log('Uploading widget image to storage path:', safePath);
  const storageRef = ref(storage, safePath);
  const uploadTask = uploadBytesResumable(storageRef, blob);
          uploadTask.then(async (snapshot) => {
          try {
            const downloadURL = await getDownloadURL(snapshot.ref);
            // Guardamos la URL pública de la imagen para que el widget nativo pueda leerla
            const roomRef = doc(db, 'rooms', roomID);
            await updateDoc(roomRef, {
              widgetUrl: downloadURL,
              widgetUpdatedAt: serverTimestamp()
            });
            console.log('Widget image uploaded for room', roomID, downloadURL);
            // Also persist URL into Android SharedPreferences so the native AppWidgetProvider
            // can immediately read the public download URL without reconstructing paths.
            try {
              // SharedPrefsModule is implemented natively (Kotlin) and registered in MainApplication.
              // Use a defensive access in case the native module isn't available in this build.
              (NativeModules as any)?.SharedPrefsModule?.setWidgetUrl?.(roomID, downloadURL);
              console.log('SharedPrefsModule.setWidgetUrl called for', roomID);
            } catch (e) {
              console.warn('Failed to call SharedPrefsModule.setWidgetUrl', e);
            }
          } catch (err) {
            console.warn('Failed getting downloadURL for widget image', err);
          }
        }).catch(err => console.warn('Upload widget image failed', err));
      } catch (err) {
        console.warn('Failed capturing widget image:', err);
      }
    }, 1200); // debounce 1.2s
    setWidgetUploadTimer(id as unknown as number);
    return () => { clearTimeout(id as any); };
  }, [paths, backgroundImage]);

  // Manual debug capture (trigger from UI) — intenta distintos métodos y guarda el resultado
  const testCapture = async () => {
    try {
      // reuse the robust runAfterInteractions wrapper from above
      const runAfterInteractionsAsync = () => new Promise<void>((resolve) => {
        try {
          const ret = InteractionManager.runAfterInteractions(() => resolve());
          if (ret && typeof (ret as any).then === 'function') (ret as any).then(() => resolve());
        } catch (e) { resolve(); }
      });
      await runAfterInteractionsAsync();

      console.log('[testCapture] viewShotRef.current =', viewShotRef.current);
      let uri: string | null = null;
      try {
        uri = await viewShotRef.current.capture?.({ result: 'tmpfile', quality: 0.8, format: 'png' });
        console.log('[testCapture] primary capture uri:', uri);
      } catch (e) {
        console.warn('[testCapture] primary capture failed', e);
      }
      if (!uri) {
        try {
          const base64 = await captureRef(viewShotRef.current, { result: 'base64', quality: 0.8, format: 'png' });
          console.log('[testCapture] captureRef base64 length:', base64?.length);
          if (base64) {
            const dataUri = `data:image/png;base64,${base64}`;
            setCaptureResult(dataUri);
            return;
          }
        } catch (e) {
          console.warn('[testCapture] captureRef base64 failed', e);
        }
      }
      if (uri) setCaptureResult(uri);
      else Alert.alert('Captura', 'No se pudo capturar la vista. Revisa los logs.');
    } catch (err) {
      console.warn('[testCapture] unexpected error', err);
      Alert.alert('Error', String(err));
    }
  };


  // --- Lógica de Dibujo (sin cambios) ---
  const onGestureEvent = (event: any) => {
    const { x, y } = event.nativeEvent;
  setCurrentPath((prevPath: PathPoint[]) => [...prevPath, { x, y }]);
  };

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      if (roomID && selectedCanvas && currentPath.length > 0) {
        const pathsRef = collection(db, 'rooms', roomID, 'canvases', selectedCanvas, 'paths');
        addDoc(pathsRef, {
          path: currentPath,
          color: selectedColor,
          width: lineWidth,
          createdAt: serverTimestamp(),
        });
      }
      setCurrentPath([]);
    }
  };

  // --- Lógica de Herramientas (¡CON 'UNDO' ACTUALIZADO!) ---
  
  // Borrar todo (sin cambios)
  const handleClear = async () => {
    if (!roomID || !selectedCanvas) return;
    // Limpiar solo la pizarra activa
    const pathsRef = collection(db, 'rooms', roomID, 'canvases', selectedCanvas, 'paths');
    const q = query(pathsRef);
    const snapshot = await getDocs(q);
    const batch = writeBatch(db);
    snapshot.forEach(doc => {
      batch.delete(doc.ref);
    });
    await batch.commit();
  };

  // --- ¡CAMBIO AQUÍ! "Deshacer" Sincronizado ---
  const handleUndo = async () => {
    if (!roomID || !selectedCanvas) return;
    // Deshacer solo en la pizarra activa
    const pathsRef = collection(db, 'rooms', roomID, 'canvases', selectedCanvas, 'paths');
    const q = query(pathsRef, orderBy('createdAt', 'desc'), limit(1));
    try {
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const lastDocId = snapshot.docs[0].id;
        await deleteDoc(doc(db, 'rooms', roomID, 'canvases', selectedCanvas, 'paths', lastDocId));
      }
    } catch (error) {
      console.error("Error al deshacer:", error);
    }
  };

  // Nueva función: elegir imagen local, subirla a Firebase Storage y sincronizar el fondo SOLO de la pizarra activa
  const handleImageUpload = async () => {
    if (!roomID || !selectedCanvas) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      alert('¡Necesitas dar permisos para elegir fotos!');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      quality: 0.8,
    });
    if (result.canceled || !result.assets || !result.assets[0]?.uri) return;
    const uri = result.assets[0].uri;
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      if (!blob || blob.size === 0) {
        alert('No se pudo obtener la imagen.');
        return;
      }
      const storageRef = ref(storage, `rooms/${roomID}/canvases/${selectedCanvas}/background_${Date.now()}.jpg`);
      const uploadTask = uploadBytesResumable(storageRef, blob);
      uploadTask.then(async () => {
        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
        const canvasDocRef = doc(db, 'rooms', roomID, 'canvases', selectedCanvas);
        await updateDoc(canvasDocRef, {
          backgroundImageUrl: downloadURL
        });
      }).catch((err) => {
        alert('Error al subir la imagen: ' + err.message);
      });
    } catch (err) {
      alert('Error al procesar la imagen: ' + ((err as any)?.message || err));
    }
  };

  // --- Renderizado (sin cambios) ---
  return (
  <SafeAreaView style={styles.container}>
    {/* Mensaje visual de diagnóstico */}
    {roomID === null && (
      <View style={{ padding: 20, alignItems: 'center' }}>
        <Text style={{ color: 'red', fontWeight: 'bold', fontSize: 18 }}>
          Por favor crea o unete a una sala para poder usar la pizarra.
        </Text>
      </View>
    )}
    {roomID && canvases.length === 0 && (
      <View style={{ padding: 20, alignItems: 'center' }}>
        <Text style={{ color: 'orange', fontWeight: 'bold', fontSize: 18 }}>
          No hay pizarras en la sala. Esperando inicialización...
        </Text>
      </View>
    )}
      {/* 1. BARRA SUPERIOR */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.createRoomButton} onPress={() => router.push('/pareja')}>
          <Ionicons name="add" size={20} color="white" />
          <Text style={styles.createRoomText}>Crear sala</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {/* Widget preview in-app */}
          <Widget roomID={roomID} />
          {/* Debug: botón para probar captura manual */}
          {__DEV__ && (
            <TouchableOpacity onPress={testCapture} style={{ marginLeft: 8, padding: 6, backgroundColor: '#EEE', borderRadius: 8 }}>
              <Text style={{ fontSize: 12, color: '#333' }}>Probar captura</Text>
            </TouchableOpacity>
          )}
            {/* Debug: botón para forzar URL de prueba al widget (no en producción) */}
            {__DEV__ && roomID && (
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const sample = 'https://via.placeholder.com/600x400.png?text=Duo+Love+Test';
                    (NativeModules as any)?.SharedPrefsModule?.setWidgetUrl?.(roomID, sample);
                    console.log('Wrote sample widget URL to SharedPrefs for', roomID, sample);
                  } catch (e) {
                    console.warn('Failed to write sample widget URL', e);
                  }
                }}
                style={{ marginLeft: 8, padding: 6, backgroundColor: '#DDE', borderRadius: 8 }}
              >
                <Text style={{ fontSize: 12, color: '#333' }}>Forzar widget</Text>
              </TouchableOpacity>
            )}
          <TouchableOpacity onPress={() => router.push('/modal')}>
            <Ionicons name="settings-outline" size={24} color="#333" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Mostrar resultado de captura de debug si está disponible */}
      {captureResult && (
        <View style={{ position: 'absolute', top: 80, right: 16, width: 140, height: 200, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#DDD' }}>
          <Image source={{ uri: captureResult }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
        </View>
      )}

      {/* 3. BARRA DE HERRAMIENTAS UNIFICADA */}
      <View style={styles.toolbar}>
        <TouchableOpacity onPress={handleClear} style={styles.toolButton}>
          <MaterialIcons name="close" size={24} color="#333" />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleImageUpload} style={styles.toolButton}>
          <MaterialIcons name="image" size={24} color="#333" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolButton}>
          <MaterialIcons name="edit" size={24} color="#007AFF" />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleUndo} style={styles.toolButton}>
          <MaterialIcons name="undo" size={24} color="#333" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolButton}>
          <MaterialIcons name="redo" size={24} color="#CCC" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolButton} onPress={() => setShowColorModal(true)}>
          <MaterialIcons name="palette" size={24} color={selectedColor} />
        </TouchableOpacity>
      </View>
      {/* Modal de colores */}
      {showColorModal && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.3)',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 100,
        }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 18, padding: 24, minWidth: 280 }}>
            <Text style={{ fontWeight: 'bold', fontSize: 18, marginBottom: 12, textAlign: 'center' }}>Elige un color</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 16 }}>
              {COLORS.map((color) => (
                <TouchableOpacity
                  key={color}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: color,
                    margin: 6,
                    borderWidth: selectedColor === color ? 3 : 1,
                    borderColor: selectedColor === color ? '#FF3B30' : '#EEE',
                  }}
                  onPress={() => { setSelectedColor(color); setShowColorModal(false); }}
                />
              ))}
            </View>
            <TouchableOpacity
              style={{ backgroundColor: '#007AFF', borderRadius: 12, padding: 10, marginBottom: 10 }}
              onPress={() => setShowWheelPicker(true)}
            >
              <Text style={{ color: '#FFF', fontWeight: 'bold', textAlign: 'center' }}>Paleta personalizada</Text>
            </TouchableOpacity>
            {/* Input tipo color personalizado (manual) */}
            <View style={{ alignItems: 'center', marginBottom: 10 }}>
              <Text style={{ marginBottom: 6 }}>Color personalizado:</Text>
              <TextInput
                style={{ width: 100, height: 36, borderWidth: 1, borderColor: '#CCC', borderRadius: 8, textAlign: 'center', marginBottom: 6 }}
                value={customColor}
                onChangeText={setCustomColor}
                placeholder="#RRGGBB"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={{ backgroundColor: customColor || '#CCC', borderRadius: 18, width: 36, height: 36, marginTop: 4, borderWidth: 2, borderColor: '#007AFF' }}
                onPress={() => { if (customColor) { setSelectedColor(customColor); setShowColorModal(false); } }}
              />
            </View>
            <TouchableOpacity
              style={{ backgroundColor: '#FF3B30', borderRadius: 12, padding: 10, marginTop: 6 }}
              onPress={() => setShowColorModal(false)}
            >
              <Text style={{ color: '#FFF', fontWeight: 'bold', textAlign: 'center' }}>Cerrar</Text>
            </TouchableOpacity>
            {/* Modal WheelColorPicker */}
            {showWheelPicker && (
              <View style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.3)',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 200,
              }}>
                <View style={{ backgroundColor: '#FFF', borderRadius: 18, padding: 24, minWidth: 280, alignItems: 'center' }}>
                  <Text style={{ fontWeight: 'bold', fontSize: 18, marginBottom: 12, textAlign: 'center' }}>Elige cualquier color</Text>
                  <WheelColorPicker
                    color={customColor || '#FF3B30'}
                    onColorChange={setCustomColor}
                    sliderSize={32}
                  />
                  <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 18 }}>
                    <TouchableOpacity
                      style={{ backgroundColor: customColor || '#CCC', borderRadius: 16, width: 48, height: 48, marginHorizontal: 8, borderWidth: 2, borderColor: '#007AFF', justifyContent: 'center', alignItems: 'center' }}
                      onPress={() => { if (customColor) { setSelectedColor(customColor); setShowWheelPicker(false); setShowColorModal(false); } }}
                    >
                      <MaterialIcons name="check" size={28} color="#FFF" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ backgroundColor: '#FF3B30', borderRadius: 16, width: 48, height: 48, marginHorizontal: 8, justifyContent: 'center', alignItems: 'center' }}
                      onPress={() => setShowWheelPicker(false)}
                    >
                      <MaterialIcons name="close" size={28} color="#FFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>
      )}

      {/* ...la barra de herramientas unificada ya está arriba... */}
      {/* 3.1. Selector de pizarras y botón agregar con scroll horizontal y diseño mejorado */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 4 }}>
          {canvases.map((canvas, idx) => {
            const isSelected = selectedCanvas === canvas.id;
            const isDefault = !!canvas.isDefault;
            return (
              <View key={canvas.id} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 6 }}>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: '#FFF',
                    borderRadius: 14,
                    borderWidth: isSelected ? 2 : 1,
                    borderColor: isSelected ? '#FF3B30' : '#DDD',
                    shadowColor: isSelected ? '#FF3B30' : '#B0B0B0',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: isSelected ? 0.15 : 0.08,
                    shadowRadius: isSelected ? 4 : 2,
                    elevation: isSelected ? 3 : 1,
                    paddingVertical: isSelected ? 6 : 4,
                    paddingHorizontal: isSelected ? 12 : 8,
                    minWidth: 60,
                  }}
                  onPress={() => setSelectedCanvas(canvas.id)}
                  activeOpacity={0.85}
                >
                  <Text style={{
                    color: isSelected ? '#FF3B30' : '#333',
                    fontWeight: 'bold',
                    fontSize: isSelected ? 15 : 12,
                    marginRight: 6,
                    flexShrink: 1,
                  }}>{canvas.name}</Text>
                  {/* Icono bloqueado si es la pizarra predeterminada */}
                  {isDefault && (
                    <MaterialIcons name="lock" size={18} color="#AAA" style={{ marginLeft: 2 }} />
                  )}
                  {/* Botón borrar pizarra, deshabilitado si es la predeterminada */}
                  <TouchableOpacity
                    onPress={() => !isDefault && handleDeleteCanvas(canvas.id)}
                    style={{ marginLeft: 2, padding: 2, opacity: isDefault ? 0.3 : 1 }}
                    disabled={isDefault}
                  >
                    <MaterialIcons name="delete" size={18} color={isSelected ? '#FF3B30' : '#AAA'} />
                  </TouchableOpacity>
                </TouchableOpacity>
              </View>
            );
          })}
          <TouchableOpacity
            style={{
              paddingVertical: 5,
              paddingHorizontal: 10,
              backgroundColor: '#FFF',
              borderRadius: 14,
              borderWidth: 2,
              borderColor: '#007AFF',
              marginHorizontal: 4,
              opacity: canvases.length >= 5 ? 0.5 : 1,
              shadowColor: '#007AFF',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.10,
              shadowRadius: 2,
              elevation: 1,
            }}
            onPress={handleAddCanvas}
            disabled={canvases.length >= 5}
            activeOpacity={0.85}
          >
            <Text style={{ color: '#007AFF', fontWeight: 'bold', fontSize: 13 }}>+ Pizarra</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* 4. LIENZO */}
      <TouchableWithoutFeedback onPress={handleCanvasPress}>
        {/* Wrapper View with collapsable={false} to avoid RN optimizations that break capture on some Android devices */}
        <View collapsable={false}>
          <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 0.8 }} style={styles.canvasContainer}>
          <ImageBackground 
            source={backgroundImage ? { uri: backgroundImage } : undefined}
            style={styles.imageBackground}
            resizeMode="cover"
          >
              <PanGestureHandler
              onGestureEvent={onGestureEvent}
              onHandlerStateChange={onHandlerStateChange}
            >
              <View style={styles.svgContainer} collapsable={false}> 
                <Svg width="100%" height="100%">
                  {/* Dibuja todos los trazos de la base de datos */}
                  {paths.map((p, index) => (
                    <Path
                      key={`path-${index}`}
                      d={createSvgPath(p.path)}
                      stroke={p.color}
                      strokeWidth={p.width}
                      fill="none"
                    />
                  ))}
                  {/* Dibuja el trazo local actual */}
                  <Path
                    d={createSvgPath(currentPath)}
                    stroke={selectedColor}
                    strokeWidth={lineWidth}
                    fill="none"
                  />
                </Svg>
                {/* Renderizar todos los textos en el canvas */}
                {canvasTexts.map(textObj => {
                  const panResponder = createPanResponder(textObj);
                  return (
                    <Animated.View
                      key={textObj.id}
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        transform: [
                          { translateX: textObj.x },
                          { translateY: textObj.y },
                          { translateX: -80 },
                          { translateY: -20 },
                        ],
                        zIndex: 10,
                        alignItems: 'center',
                      }}
                      {...(textObj.selected ? panResponder.panHandlers : {})}
                    >
                      <Text
                        onPress={() => handleTextPress(textObj.id)}
                        style={{ fontSize: textObj.fontSize, color: '#333', backgroundColor: 'rgba(255,255,255,0.7)', padding: 6, borderRadius: 8, borderWidth: 1, borderColor: textObj.selected ? '#007AFF' : '#FF3B30', fontWeight: 'bold' }}
                      >
                        {textObj.text}
                      </Text>
                      {/* Controles flotantes solo si está seleccionado */}
                      {textObj.selected && (
                        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 4, alignItems: 'center' }}>
                          <TouchableOpacity onPress={() => handleChangeFontSize(textObj.id, -2)} style={{ backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#FF3B30', padding: 4, marginHorizontal: 4 }}>
                            <Text style={{ fontSize: 18, color: '#FF3B30', fontWeight: 'bold' }}>-</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleChangeFontSize(textObj.id, 2)} style={{ backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#FF3B30', padding: 4, marginHorizontal: 4 }}>
                            <Text style={{ fontSize: 18, color: '#FF3B30', fontWeight: 'bold' }}>+</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeleteText(textObj.id)} style={{ backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#FF0000', padding: 4, marginHorizontal: 4 }}>
                            <MaterialIcons name="close" size={18} color="#FF0000" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </Animated.View>
                  );
                })}
              </View>
            </PanGestureHandler>
          </ImageBackground>
          </ViewShot>
        </View>
      </TouchableWithoutFeedback>

      {/* Barra de grosor abajo */}
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFF',
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderTopWidth: 1,
        borderTopColor: '#EEE',
      }}>
        <Text style={{ marginRight: 12, fontWeight: 'bold', color: '#333' }}>Grosor: {lineWidth}</Text>
        <Slider
          style={{ width: 180, height: 40 }}
          minimumValue={1}
          maximumValue={20}
          step={1}
          value={lineWidth}
          minimumTrackTintColor="#FF3B30"
          maximumTrackTintColor="#CCC"
          thumbTintColor="#FF3B30"
          onValueChange={setLineWidth}
        />
      </View>

      {/* 6. BARRA INFERIOR: Solo campo para escribir y botón */}
      <View style={styles.bottomBar}>
        <FontAwesome name="heart-o" size={24} color="#CCC" style={styles.heartIcon} />
        <TextInput
          style={{
            flex: 1,
            backgroundColor: '#FFF',
            borderRadius: 8,
            borderWidth: 1,
            borderColor: '#FF3B30',
            paddingHorizontal: 10,
            color: '#333',
            marginRight: 8,
          }}
          placeholder="Escribe tu texto..."
          value={inputText}
          onChangeText={setInputText}
          onSubmitEditing={handleAddTextToCanvas}
          returnKeyType="done"
        />
        <TouchableOpacity style={styles.sendButton} onPress={handleAddTextToCanvas}>
          <MaterialCommunityIcons name="arrow-up" size={24} color="white" />
        </TouchableOpacity>
      </View>

      {/* Banner de AdMob */}
      {/*
      <AdMobBanner
        bannerSize="smartBannerPortrait"
        adUnitID="ca-app-pub-6887015448861752/4339909727"
        servePersonalizedAds={true}
        onDidFailToReceiveAdWithError={(error: string) => console.log('Error AdMob:', error)}
        style={{ marginTop: 8 }}
      />
      */}
    </SafeAreaView>
  );
}

// --- ESTILOS REDISEÑADOS ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#FFF',
    borderBottomWidth: 0,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  createRoomButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF3B30',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 24,
    shadowColor: '#FF3B30',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  createRoomText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 7,
    fontSize: 16,
    letterSpacing: 0.5,
  },
  paletteContainer: {
    paddingVertical: 14,
    paddingHorizontal: 10,
    backgroundColor: '#FFF',
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderRadius: 18,
    marginHorizontal: 16,
    marginTop: 10,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.10,
    shadowRadius: 4,
    elevation: 2,
  },
  colorCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#EEE',
    marginHorizontal: 2,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.10,
    shadowRadius: 2,
    elevation: 1,
  },
  selectedColor: {
    borderColor: '#FF3B30',
    borderWidth: 3,
    shadowColor: '#FF3B30',
    shadowOpacity: 0.25,
    elevation: 3,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 18,
    marginHorizontal: 16,
    marginTop: 10,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.10,
    shadowRadius: 4,
    elevation: 2,
  },
  toolButton: {
    padding: 8,
    backgroundColor: '#F7F8FA',
    borderRadius: 16,
    marginHorizontal: 2,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.10,
    shadowRadius: 2,
    elevation: 1,
  },
  canvasContainer: {
    flex: 1,
    backgroundColor: '#FFF',
    marginHorizontal: 18,
    marginVertical: 16,
    borderRadius: 32,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  // Styles applied only while capturing to avoid Android composition issues
  canvasContainerCapture: {
    borderRadius: 0,
    overflow: 'visible',
    elevation: 0,
    shadowOpacity: 0,
  },
  imageBackground: {
    flex: 1,
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
    borderRadius: 32,
  },
  svgContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderTopWidth: 0,
    borderTopColor: '#EEE',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#B0B0B0',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.10,
    shadowRadius: 6,
    elevation: 4,
  },
  heartIcon: {
    marginRight: 12,
    color: '#FF3B30',
  },
  bottomText: {
    flex: 1,
    color: '#AAA',
  },
  sendButton: {
    backgroundColor: '#FF3B30',
    borderRadius: 28,
    padding: 10,
    marginLeft: 12,
    shadowColor: '#FF3B30',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
});