import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
} from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Linking,
  Platform,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CameraView, useCameraPermissions } from 'expo-camera';

/* ------------------------------------------------------------------ */
/* Estado global: lista de fotos (compartilhada entre as duas telas)   */
/* ------------------------------------------------------------------ */
const PhotosContext = createContext(null);

function PhotosProvider({ children }) {
  const [photos, setPhotos] = useState([]);

  const addPhoto = useCallback((uri) => {
    const photo = {
      id: String(Date.now()),
      uri,
      date: new Date().toLocaleString('pt-BR'),
    };
    setPhotos((prev) => [photo, ...prev]);
  }, []);

  const removePhoto = useCallback((id) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }, []);

  return (
    <PhotosContext.Provider value={{ photos, addPhoto, removePhoto }}>
      {children}
    </PhotosContext.Provider>
  );
}

const usePhotos = () => useContext(PhotosContext);

/* ------------------------------------------------------------------ */
/* Tela 1: Câmera                                                      */
/* ------------------------------------------------------------------ */
function CameraScreen({ navigation }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState('back');
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const cameraRef = useRef(null);
  const { photos, addPhoto } = usePhotos();

  // 1) Permissão ainda carregando
  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#6C63FF" />
      </View>
    );
  }

  // 2) Permissão negada ou ainda não pedida: mensagem amigável, sem erro
  if (!permission.granted) {
    const blocked = permission.canAskAgain === false;
    return (
      <View style={styles.center}>
        <Text style={styles.emoji}>📷</Text>
        <Text style={styles.title}>Precisamos da sua câmera</Text>
        <Text style={styles.message}>
          {blocked
            ? 'O acesso à câmera foi negado. Ative a permissão nas configurações do aparelho para tirar fotos.'
            : 'Para tirar fotos para o seu diário, permita o acesso à câmera.'}
        </Text>
        {blocked ? (
          Platform.OS !== 'web' && (
            <Pressable
              style={styles.primaryButton}
              onPress={() => Linking.openSettings()}
            >
              <Text style={styles.primaryButtonText}>Abrir configurações</Text>
            </Pressable>
          )
        ) : (
          <Pressable style={styles.primaryButton} onPress={requestPermission}>
            <Text style={styles.primaryButtonText}>Permitir câmera</Text>
          </Pressable>
        )}
        <Pressable
          style={styles.secondaryButton}
          onPress={() => navigation.navigate('Galeria')}
        >
          <Text style={styles.secondaryButtonText}>
            Ver galeria ({photos.length})
          </Text>
        </Pressable>
      </View>
    );
  }

  // 3) Permissão concedida
  const takePhoto = async () => {
    if (!cameraRef.current || !ready || taking) return;
    try {
      setTaking(true);
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      if (photo?.uri) addPhoto(photo.uri);
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível tirar a foto. Tente novamente.');
    } finally {
      setTaking(false);
    }
  };

  const toggleFacing = () => {
    setReady(false);
    setFacing((f) => (f === 'back' ? 'front' : 'back'));
  };

  return (
    <View style={styles.cameraContainer}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        onCameraReady={() => setReady(true)}
        onMountError={() =>
          Alert.alert('Erro', 'Não foi possível iniciar a câmera.')
        }
      />

      <View style={styles.controls}>
        {/* Miniatura da última foto -> abre a galeria */}
        <Pressable
          style={styles.thumbButton}
          onPress={() => navigation.navigate('Galeria')}
        >
          {photos.length > 0 ? (
            <Image source={{ uri: photos[0].uri }} style={styles.thumb} />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]}>
              <Text style={{ fontSize: 22 }}>🖼️</Text>
            </View>
          )}
          {photos.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{photos.length}</Text>
            </View>
          )}
        </Pressable>

        {/* Botão de captura */}
        <Pressable
          onPress={takePhoto}
          disabled={!ready || taking}
          style={[styles.shutterOuter, (!ready || taking) && { opacity: 0.5 }]}
        >
          <View style={styles.shutterInner} />
        </Pressable>

        {/* Alternar câmera frontal/traseira */}
        <Pressable style={styles.flipButton} onPress={toggleFacing}>
          <Text style={{ fontSize: 26 }}>🔄</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Tela 2: Galeria                                                     */
/* ------------------------------------------------------------------ */
function GalleryScreen({ navigation }) {
  const { photos, removePhoto } = usePhotos();
  const [selected, setSelected] = useState(null);
  const { width } = useWindowDimensions();

  const columns = 3;
  const gap = 6;
  const size = (width - gap * (columns + 1)) / columns;

  const confirmDelete = (photo) => {
    const doDelete = () => {
      removePhoto(photo.id);
      setSelected(null);
    };
    if (Platform.OS === 'web') {
      doDelete();
      return;
    }
    Alert.alert('Excluir foto', 'Deseja excluir esta foto do diário?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: doDelete },
    ]);
  };

  if (photos.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emoji}>🖼️</Text>
        <Text style={styles.title}>Nenhuma foto ainda</Text>
        <Text style={styles.message}>
          Tire sua primeira foto para ela aparecer aqui.
        </Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => navigation.navigate('Câmera')}
        >
          <Text style={styles.primaryButtonText}>Abrir câmera</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.galleryContainer}>
      <FlatList
        data={photos}
        keyExtractor={(item) => item.id}
        numColumns={columns}
        contentContainerStyle={{ padding: gap / 2 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setSelected(item)}
            style={{ margin: gap / 2 }}
          >
            <Image
              source={{ uri: item.uri }}
              style={{ width: size, height: size, borderRadius: 8 }}
            />
          </Pressable>
        )}
      />

      {/* Visualização em tela cheia */}
      <Modal
        visible={!!selected}
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        {selected && (
          <View style={styles.modal}>
            <Image
              source={{ uri: selected.uri }}
              style={styles.fullImage}
              resizeMode="contain"
            />
            <Text style={styles.dateText}>{selected.date}</Text>
            <View style={styles.modalActions}>
              <Pressable
                style={styles.secondaryButtonDark}
                onPress={() => setSelected(null)}
              >
                <Text style={styles.primaryButtonText}>Fechar</Text>
              </Pressable>
              <Pressable
                style={styles.deleteButton}
                onPress={() => confirmDelete(selected)}
              >
                <Text style={styles.primaryButtonText}>Excluir</Text>
              </Pressable>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Navegação                                                           */
/* ------------------------------------------------------------------ */
const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <PhotosProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Câmera"
          screenOptions={{
            headerStyle: { backgroundColor: '#6C63FF' },
            headerTintColor: '#fff',
            headerTitleStyle: { fontWeight: '700' },
          }}
        >
          <Stack.Screen
            name="Câmera"
            component={CameraScreen}
            options={{ title: 'Diário de Fotos' }}
          />
          <Stack.Screen
            name="Galeria"
            component={GalleryScreen}
            options={{ title: 'Minha Galeria' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </PhotosProvider>
  );
}

/* ------------------------------------------------------------------ */
/* Estilos                                                             */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F5F5FA',
  },
  emoji: { fontSize: 56, marginBottom: 12 },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#222',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  primaryButton: {
    backgroundColor: '#6C63FF',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 24,
  },
  primaryButtonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondaryButton: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  secondaryButtonText: { color: '#6C63FF', fontWeight: '600', fontSize: 15 },

  cameraContainer: { flex: 1, backgroundColor: '#000' },
  controls: {
    position: 'absolute',
    bottom: 32,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
  },
  shutterOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  thumbButton: { width: 56, height: 56 },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#fff',
  },
  thumbEmpty: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FF4D6D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  flipButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  galleryContainer: { flex: 1, backgroundColor: '#F5F5FA' },
  modal: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  fullImage: { width: '100%', height: '75%' },
  dateText: { color: '#ccc', marginTop: 12, fontSize: 14 },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  secondaryButtonDark: {
    backgroundColor: '#444',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
  },
  deleteButton: {
    backgroundColor: '#E5384F',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
  },
});
