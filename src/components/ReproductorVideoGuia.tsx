import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
  TouchableOpacity,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { WebView } from 'react-native-webview';
import { supabase } from '../utils/supabase';
import { BUCKET_VIDEOS_GUIA } from '../services/modulosService';
import { colores, textos } from '../tema/kairos';

interface ReproductorVideoGuiaProps {
  url?: string | null;
}

const extraerIdYouTube = (url: string): string | null => {
  const regex =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = url.match(regex);
  return match ? match[1] : null;
};

const esUrlYouTube = (url: string): boolean => {
  const lower = url.toLowerCase();
  return lower.includes('youtube.com') || lower.includes('youtu.be');
};

export const ReproductorVideoGuia = ({ url }: ReproductorVideoGuiaProps) => {
  const videoRef = useRef<Video>(null);
  const [uriFinal, setUriFinal] = useState<string | null>(null);
  const [youtubeId, setYoutubeId] = useState<string | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    const prepararVideo = async () => {
      setCargando(true);
      setError(null);
      setUriFinal(null);
      setYoutubeId(null);

      const urlLimpia = url?.trim();
      if (!urlLimpia) {
        if (activo) setCargando(false);
        return;
      }

      // 1. Caso YouTube
      if (esUrlYouTube(urlLimpia)) {
        const id = extraerIdYouTube(urlLimpia);
        if (!id) {
          if (activo) {
            setError('El enlace de YouTube no tiene un formato válido.');
            setCargando(false);
          }
          return;
        }
        if (activo) {
          setYoutubeId(id);
          setUriFinal(urlLimpia);
          setCargando(false);
        }
        return;
      }

      // 1b. Caso archivo local recién adjuntado antes de subir (blob:, file:, data:, content:)
      if (/^(blob:|file:|data:|content:)/i.test(urlLimpia)) {
        if (activo) {
          setUriFinal(urlLimpia);
          setCargando(false);
        }
        return;
      }

      // 2. Caso URL externa directa (http/https)
      if (/^https?:\/\//i.test(urlLimpia)) {
        try {
          new URL(urlLimpia);
          if (activo) {
            setUriFinal(urlLimpia);
            setCargando(false);
          }
        } catch {
          if (activo) {
            setError('La dirección del vídeo no es una URL válida.');
            setCargando(false);
          }
        }
        return;
      }

      // 3. Caso archivo subido al bucket 'videos-guia' de Supabase
      try {
        const { data, error: storageError } = await supabase.storage
          .from(BUCKET_VIDEOS_GUIA)
          .createSignedUrl(urlLimpia, 3600);

        if (storageError || !data?.signedUrl) {
          const { data: publicData } = supabase.storage
            .from(BUCKET_VIDEOS_GUIA)
            .getPublicUrl(urlLimpia);

          if (publicData?.publicUrl) {
            if (activo) setUriFinal(publicData.publicUrl);
          } else if (activo) {
            setError('No se encontró el archivo de vídeo en el servidor.');
          }
        } else if (activo) {
          setUriFinal(data.signedUrl);
        }
      } catch {
        if (activo) {
          setError('Error al conectar con el almacenamiento de vídeos.');
        }
      } finally {
        if (activo) setCargando(false);
      }
    };

    prepararVideo();

    return () => {
      activo = false;
    };
  }, [url]);

  if (!url?.trim()) {
    return <Text style={styles.sinVideo}>Este módulo no tiene vídeo guía asignado.</Text>;
  }

  if (cargando) {
    return (
      <View style={styles.estadoCaja}>
        <ActivityIndicator size="small" color={colores.amarillo} />
        <Text style={styles.textoEstado}>Cargando vídeo guía...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorCaja}>
        <Text style={styles.errorTitulo}>No se puede reproducir el vídeo guía</Text>
        <Text style={styles.errorDetalle}>{error}</Text>
      </View>
    );
  }

  // Reproductor embebido 16:9 para YouTube (Web y Móvil)
  if (youtubeId) {
    if (Platform.OS === 'web') {
      return (
        <View style={styles.marcoVideo}>
          {React.createElement('iframe', {
            src: `https://www.youtube.com/embed/${youtubeId}?rel=0`,
            style: {
              width: '100%',
              height: '100%',
              border: 'none',
            },
            allow:
              'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
            allowFullScreen: true,
            title: 'Vídeo guía del módulo',
          })}
        </View>
      );
    }

    const htmlYouTube = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
          <style>
            html, body { margin: 0; padding: 0; width: 100%; height: 100%; background-color: #000; overflow: hidden; }
            iframe { width: 100%; height: 100%; border: 0; }
          </style>
        </head>
        <body>
          <iframe
            src="https://www.youtube.com/embed/${youtubeId}?rel=0&playsinline=1"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowfullscreen
          ></iframe>
        </body>
      </html>
    `;

    return (
      <View style={styles.marcoVideo}>
        <WebView
          source={{ html: htmlYouTube, baseUrl: 'https://www.youtube.com' }}
          style={styles.rellenoCompleto}
          javaScriptEnabled
          domStorageEnabled
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          nestedScrollEnabled
          mediaPlaybackRequiresUserAction={false}
          onError={() => {
            setError('No se pudo cargar el vídeo de YouTube en este dispositivo.');
          }}
        />
      </View>
    );
  }

  // Reproductor 16:9 para vídeos de Supabase Storage o enlaces directos
  if (uriFinal) {
    return (
      <View style={styles.bloqueVideo}>
        <View style={styles.marcoVideo}>
          <Video
            ref={videoRef}
            source={{ uri: uriFinal }}
            style={styles.rellenoCompleto}
            videoStyle={styles.rellenoCompleto}
            useNativeControls
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay={false}
            onError={() => {
              setError(
                'El archivo no existe, está dañado o el formato de vídeo no es compatible con este dispositivo.'
              );
            }}
          />
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.botonPantallaCompleta}
          onPress={() => videoRef.current?.presentFullscreenPlayer()}
        >
          <Text style={textos.cuerpoSemibold}>Ver a pantalla completa →</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return null;
};

// Estilo KAIRÓS: el vídeo en un marco redondeado (como el de «Evidencias») y avisos con los colores de la app
const styles = StyleSheet.create({
  bloqueVideo: { width: '100%', maxWidth: 640, gap: 4 },
  marcoVideo: {
    width: '100%',
    maxWidth: 640,
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#D9EAF8',
  },
  rellenoCompleto: { width: '100%', height: '100%' },
  botonPantallaCompleta: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' },
  sinVideo: { ...textos.cuerpo, color: colores.grisOscuro },
  estadoCaja: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, borderRadius: 12, backgroundColor: colores.fondo },
  textoEstado: { ...textos.cuerpo },
  errorCaja: { gap: 4, padding: 16, borderRadius: 12, backgroundColor: '#FDECEA' },
  errorTitulo: { ...textos.cuerpoSemibold, color: '#B71C1C' },
  errorDetalle: { ...textos.micro },
});
