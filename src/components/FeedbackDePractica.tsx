import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Pressable, GestureResponderEvent } from 'react-native';
import { Image } from 'expo-image';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { supabase } from '../utils/supabase';
import { frasesDelResumen } from '../services/momentosResumen';
import { puntosDe } from '../services/evidenciasService';
import { fechaCortaTarea } from '../services/inicioFamiliaService';
import { FrasesConMomento } from './ResumenConMomentos';
import { colores, fuentes, textos } from '../tema/kairos';

// Feedback de la terapeuta tal y como lo ve la familia (pestaña «Feedback» de una práctica, «Buscar feedbacks»
// y el calendario de hitos). Estilo KAIRÓS: arriba lo que dice la terapeuta, en el recuadro azul su nota de voz
// y, en amarillo, el resumen de la IA con la misma estructura que el «Asistente de IA» de la terapeuta.

// UT 1402: el reproductor deja aquí la función para que suene desde un segundo concreto
type SaltarA = React.MutableRefObject<((segundo: number) => void) | null>;

const formatearTiempo = (segundos: number) => {
  if (!Number.isFinite(segundos) || segundos < 0) return '0:00';
  const total = Math.floor(segundos);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

// ---- Nota de voz de la terapeuta (expo-audio) ----
const ReproductorAudio = ({ uri, saltarA }: { uri: string; saltarA?: SaltarA }) => {
  const player = useAudioPlayer(uri);
  const estado = useAudioPlayerStatus(player);

  // UT 1402: al pulsar una frase del resumen, la nota de voz suena desde el momento en que se dijo
  useEffect(() => {
    if (!saltarA) return;
    saltarA.current = async (segundo: number) => {
      await player.seekTo(segundo);
      player.play();
    };
    return () => {
      saltarA.current = null;
    };
  }, [player, saltarA]);

  const alPulsar = async () => {
    if (estado.playing) {
      player.pause();
      return;
    }
    if (estado.didJustFinish) await player.seekTo(0);
    player.play();
  };

  // Barra arrastrable: mientras se arrastra se ve dónde quedará; al soltar, la nota salta a ese segundo
  const [anchoBarra, setAnchoBarra] = useState(0);
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const duracion = estado.duration > 0 ? estado.duration : 0;
  const segundoEn = (e: GestureResponderEvent) =>
    anchoBarra > 0 ? (Math.min(anchoBarra, Math.max(0, e.nativeEvent.locationX)) / anchoBarra) * duracion : 0;
  const saltar = async (segundo: number) => {
    if (duracion <= 0) return;
    await player.seekTo(Math.min(duracion, Math.max(0, segundo)));
  };

  const actual = arrastrando ?? estado.currentTime;
  const progreso = duracion > 0 ? Math.min(1, Math.max(0, actual / duracion)) : 0;

  return (
    <View style={styles.notaDeVoz} testID="nota-de-voz">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={estado.playing ? 'Pausar la nota de voz' : 'Escuchar la nota de voz'}
        style={({ pressed }) => [styles.botonPlay, pressed && styles.pulsado]}
        onPress={alPulsar}
      >
        <Text style={styles.iconoPlay}>{estado.playing ? '❚❚' : '▶'}</Text>
      </Pressable>
      <View style={styles.flex}>
        <Text style={textos.cuerpoSemibold}>Nota de voz de tu terapeuta</Text>
        {/* Zona táctil de 44 px; la barra visible es la línea de 6 px con el círculo encima */}
        <View
          testID="barra-nota-de-voz"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Posición de la nota de voz"
          accessibilityValue={{ min: 0, max: Math.round(duracion), now: Math.round(actual), text: formatearTiempo(actual) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => saltar(estado.currentTime + (e.nativeEvent.actionName === 'increment' ? 5 : -5))}
          style={styles.zonaBarra}
          onLayout={(e) => setAnchoBarra(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => duracion > 0}
          onMoveShouldSetResponder={() => duracion > 0}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => setArrastrando(segundoEn(e))}
          onResponderMove={(e) => setArrastrando(segundoEn(e))}
          onResponderRelease={(e) => {
            const segundo = segundoEn(e);
            setArrastrando(null);
            saltar(segundo);
          }}
          onResponderTerminate={() => setArrastrando(null)}
        >
          <View style={styles.pista} pointerEvents="none">
            <View style={[styles.relleno, { width: `${progreso * 100}%` }]} />
          </View>
          <View style={[styles.circulo, { left: `${progreso * 100}%` }]} pointerEvents="none" />
        </View>
        <Text style={textos.micro}>
          {formatearTiempo(actual)} / {duracion > 0 ? formatearTiempo(duracion) : '--:--'}
        </Text>
      </View>
    </View>
  );
};

// Los tres apartados del resumen, como en el «Asistente de IA» de la terapeuta
const APARTADOS = [
  { clave: 'punto_fuerte', titulo: 'Punto fuerte' },
  { clave: 'a_mejorar', titulo: 'A mejorar' },
  { clave: 'foco_semana', titulo: 'Foco de esta semana' },
] as const;

export const FeedbackDePractica = ({ feedback }: { feedback: any }) => {
  // Aseguramos que tenemos el objeto (por si viene en un array)
  const feedbackObj = Array.isArray(feedback) ? feedback[0] : feedback;

  const [audioUrlFirmada, setAudioUrlFirmada] = useState<string | null>(null);
  const [cargandoAudio, setCargandoAudio] = useState(true);
  const saltarA: SaltarA = useRef(null);

  // URL segura (firmada) de la nota de voz
  useEffect(() => {
    const obtenerUrl = async () => {
      if (!feedbackObj?.audio_url) {
        setCargandoAudio(false);
        return;
      }
      if (/^https?:\/\//.test(feedbackObj.audio_url)) {
        setAudioUrlFirmada(feedbackObj.audio_url);
        setCargandoAudio(false);
        return;
      }
      try {
        const ruta = feedbackObj.audio_url.replace(/^feedbacks\//, '');
        const { data, error } = await supabase.storage.from('feedbacks').createSignedUrl(ruta, 3600);
        if (data?.signedUrl) setAudioUrlFirmada(data.signedUrl);
        if (error) console.error('Error al obtener url firmada:', error);
      } catch (err) {
        console.error('Error al obtener audio', err);
      } finally {
        setCargandoAudio(false);
      }
    };
    obtenerUrl();
  }, [feedbackObj?.audio_url]);

  if (!feedbackObj) return null;

  // El resumen a veces llega guardado como texto JSON (incluso dos veces)
  let resumenIA: any = null;
  if (feedbackObj.resumen_estructurado) {
    if (typeof feedbackObj.resumen_estructurado === 'object') {
      resumenIA = feedbackObj.resumen_estructurado;
    } else if (typeof feedbackObj.resumen_estructurado === 'string') {
      try {
        let parsed = JSON.parse(feedbackObj.resumen_estructurado);
        if (typeof parsed === 'string') parsed = JSON.parse(parsed);
        resumenIA = parsed;
      } catch (e) {
        console.error('Error al parsear JSON:', e);
      }
    }
  }

  const aprobado = feedbackObj.resumen_aprobado === true || feedbackObj.resumen_aprobado === 'true';
  const transcripcion: string | null = feedbackObj.transcripcion?.trim() || null;
  const resumenEscrito: string | null = feedbackObj.resumen_escrito?.trim() || null;

  // UT 1353: lo escrito solo se muestra cuando la terapeuta lo ha revisado y enviado
  // (resumen aprobado o escrito por ella). Antes, la familia solo oye la nota de voz.
  const revisadoPorTerapeuta = aprobado || Boolean(resumenEscrito);
  // Lo que dice la terapeuta: la transcripción revisada o, si no hay, el texto que escribió ella
  const textoPrincipal = revisadoPorTerapeuta ? transcripcion ?? resumenEscrito : null;
  // Resumen escrito por ella en lugar del de la IA (cuando además hay transcripción)
  const resumenPropio = !aprobado && transcripcion && resumenEscrito ? resumenEscrito : null;

  const textoApartado = (clave: (typeof APARTADOS)[number]['clave']): string =>
    ((clave === 'foco_semana' ? resumenIA?.foco_semana ?? resumenIA?.foco_proxima_semana : resumenIA?.[clave]) ?? '').trim();
  const apartadosConTexto = aprobado && resumenIA ? APARTADOS.filter(({ clave }) => textoApartado(clave)) : [];

  // UT 1402: cada frase con el minuto de la nota de voz (los resúmenes anteriores no lo tienen)
  const frases = frasesDelResumen(resumenIA);
  const escucharDesde = audioUrlFirmada ? (segundo: number) => saltarA.current?.(segundo) : undefined;

  const enviado = feedbackObj.enviado_en ?? feedbackObj.fecha_evaluacion ?? null;

  return (
    <View style={styles.contenedor}>
      {enviado ? <Text style={[textos.cuerpo, styles.fecha]}>{fechaCortaTarea(enviado)}</Text> : null}

      {textoPrincipal ? <Text style={[textos.cuerpo, styles.textoPrincipal]}>{textoPrincipal}</Text> : null}

      {/* Nota de voz (recuadro azul) */}
      {feedbackObj.audio_url ? (
        cargandoAudio ? (
          <View style={styles.notaDeVoz}>
            <ActivityIndicator size="small" color={colores.negro} />
          </View>
        ) : audioUrlFirmada ? (
          <ReproductorAudio uri={audioUrlFirmada} saltarA={saltarA} />
        ) : (
          <Text style={[textos.cuerpo, styles.textoError]}>No se pudo cargar la nota de voz.</Text>
        )
      ) : null}

      {/* Resumen con IA, aprobado por la terapeuta */}
      {apartadosConTexto.length > 0 ? (
        <View style={styles.resumen} testID="resumen-ia-familia">
          <View style={styles.cabeceraResumen}>
            <View style={styles.iconoIA}>
              <Image source={require('../../assets/kairos/ia-magia.svg')} style={styles.icono26} contentFit="contain" />
            </View>
            <View style={styles.flex}>
              <Text style={textos.tituloSeccion}>Resumen con IA</Text>
              <Text style={textos.cuerpo}>Revisado por tu terapeuta</Text>
            </View>
          </View>
          {apartadosConTexto.map(({ clave, titulo }) => (
            <View key={clave} style={styles.apartado}>
              <Text style={styles.tituloApartado}>{titulo}</Text>
              {frases?.[clave]?.length ? (
                <FrasesConMomento frases={frases[clave]} onEscuchar={escucharDesde} />
              ) : (
                puntosDe(textoApartado(clave)).map((p, i) => (
                  <Text key={i} style={textos.cuerpo}>
                    {'•  '}
                    {p}
                  </Text>
                ))
              )}
            </View>
          ))}
        </View>
      ) : resumenPropio ? (
        <View style={styles.resumen} testID="resumen-propio-familia">
          <Text style={textos.tituloSeccion}>Resumen de tu terapeuta</Text>
          <Text style={textos.cuerpo}>{resumenPropio}</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  contenedor: { gap: 16 },
  fecha: { alignSelf: 'flex-end' },
  textoPrincipal: { fontSize: 15, lineHeight: 22 },
  // Recuadro azul de la nota de voz (como el del material en Figma)
  notaDeVoz: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 24,
    borderRadius: 16,
    backgroundColor: '#D9EAF8',
  },
  botonPlay: {
    width: 55,
    height: 55,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.negro,
  },
  pulsado: { opacity: 0.8 },
  iconoPlay: { fontFamily: fuentes.bold, fontSize: 18, color: colores.blanco },
  zonaBarra: { height: 44, justifyContent: 'center', cursor: 'pointer' } as object,
  pista: { height: 6, borderRadius: 3, backgroundColor: colores.blanco, overflow: 'hidden' },
  relleno: { height: 6, borderRadius: 3, backgroundColor: colores.verde },
  // Círculo que se arrastra (centrado sobre la posición actual)
  circulo: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    backgroundColor: colores.verde,
    borderWidth: 3,
    borderColor: colores.blanco,
  },
  textoError: { color: colores.naranja },
  // Resumen (amarillo, como la zona inferior de la práctica en Figma)
  resumen: { gap: 20, padding: 24, borderRadius: 24, backgroundColor: colores.amarilloSuave },
  cabeceraResumen: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconoIA: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.negro,
  },
  icono26: { width: 26, height: 26 },
  apartado: { gap: 8 },
  tituloApartado: { fontFamily: fuentes.bold, fontSize: 20, color: colores.texto },
});
