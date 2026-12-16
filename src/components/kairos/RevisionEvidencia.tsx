import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { ResizeMode, Video } from 'expo-av';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { colores, fuentes, textos } from '../../tema/kairos';
import { Aviso, BotonPrincipal } from './Comunes';
import { EstadoPastilla } from './BandejaEvidencias';
import {
  Evidencia,
  SECCIONES_RESUMEN,
  puntosDe,
  textoDeSeccion,
  textoDelFeedback,
} from '../../services/evidenciasService';
import { horaRelativa } from '../../services/inicioTerapeutaService';
import { obtenerUrlVideo } from '../../services/tareasService';
import {
  ResumenEstructurado,
  actualizarFeedbackFinal,
  crearFeedbackInicial,
  procesarAudioConIA,
} from '../../services/feedbackService';
import { enviarFeedback } from '../../services/darFeedbackService';
import { FrasesPorApartado, frasesDelResumen, resumenParaGuardar, textoDeFrases } from '../../services/momentosResumen';
import { ResumenEditableConMomentos } from '../ResumenConMomentos';
import { notaDeVozParaSaltar } from '../../services/notaDeVozWav';

// Panel derecho de «Evidencias» (Figma: «Detalle de evidencia» + «Asistente de IA»).
// Por revisar: la terapeuta escribe o graba el feedback (la IA lo transcribe y propone un resumen, UT 1122),
// revisa el resumen y lo aprueba o lo descarta (UT 1353), y lo envía. Revisada: todo en solo lectura.

type Pestana = 'overview' | 'feedback' | 'comentarios';
type Decision = 'pendiente' | 'aprobado' | 'descartado';
type Fase = 'listo' | 'procesando' | 'enviando';
type ResumenEditable = Record<(typeof SECCIONES_RESUMEN)[number]['clave'], string>;

const RESUMEN_VACIO: ResumenEditable = { punto_fuerte: '', a_mejorar: '', foco_semana: '' };
const resumenEditableDe = (r: ResumenEstructurado | null): ResumenEditable => ({
  punto_fuerte: textoDeSeccion(r, 'punto_fuerte'),
  a_mejorar: textoDeSeccion(r, 'a_mejorar'),
  foco_semana: textoDeSeccion(r, 'foco_semana'),
});
const tieneResumen = (r: ResumenEditable) => Object.values(r).some((t) => t.trim() !== '');
const textoDeError = (e: unknown) => (e instanceof Error ? e.message : 'Error desconocido');
const minutos = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// «Enviada por la familia hoy, 14:30»
const enviadaEl = (iso: string | null, hoy?: Date) => {
  const cuando = horaRelativa(iso, hoy);
  return cuando ? `Enviada por la familia ${cuando.charAt(0).toLowerCase()}${cuando.slice(1)}` : 'Enviada por la familia';
};

export const RevisionEvidencia = ({ evidencia, onEnviado, hoy }: { evidencia: Evidencia; onEnviado: () => void; hoy?: Date }) => {
  const revisada = evidencia.estado === 'revisada';
  // En «Por revisar» puede haber un borrador: nota de voz grabada y procesada que no se llegó a enviar
  const borrador = revisada ? null : evidencia.feedback;

  const [pestana, setPestana] = useState<Pestana>('feedback');
  const [texto, setTexto] = useState(borrador?.transcripcion ?? '');
  const [feedbackId, setFeedbackId] = useState<string | null>(borrador?.id ?? null);
  const [resumen, setResumen] = useState<ResumenEditable>(borrador ? resumenEditableDe(borrador.resumen) : RESUMEN_VACIO);
  const [resumenOriginal, setResumenOriginal] = useState<ResumenEstructurado | null>(borrador?.resumen ?? null);
  // UT 1402: frases del resumen con el minuto de la nota de voz, y la nota de voz para oírlas
  const [frases, setFrases] = useState<FrasesPorApartado | null>(borrador ? frasesDelResumen(borrador.resumen) : null);
  const [rutaAudio, setRutaAudio] = useState<string | null>(borrador?.audioUrl ?? null);
  const [decision, setDecision] = useState<Decision>('pendiente');
  const [asistenteAbierto, setAsistenteAbierto] = useState(false);
  const [fase, setFase] = useState<Fase>('listo');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const grabadora = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const estadoGrabadora = useAudioRecorderState(grabadora);
  const grabando = estadoGrabadora.isRecording;
  const ocupado = fase !== 'listo' || grabando;
  // PA de corregir práctica: sin feedback escrito o transcrito, el botón de enviar está desactivado
  const sinFeedback = !texto.trim();

  // ---- Micrófono: grabar, y al parar, transcribir y resumir con la IA ----
  const grabar = async () => {
    setMensaje(null);
    try {
      const permiso = await requestRecordingPermissionsAsync();
      if (!permiso.granted) {
        setMensaje({ tipo: 'error', texto: 'Permite el uso del micrófono para grabar el feedback.' });
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await grabadora.prepareToRecordAsync();
      grabadora.record();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: 'No se pudo empezar a grabar: ' + textoDeError(e) });
    }
  };

  const pararYTranscribir = async () => {
    setFase('procesando');
    setMensaje({ tipo: 'ok', texto: 'Transcribiendo la nota de voz y preparando el resumen…' });
    try {
      await grabadora.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const grabacion = grabadora.uri;
      if (!grabacion) throw new Error('No se ha guardado la grabación.');
      // UT 1402: en la web se sube en WAV, si no el navegador no deja saltar al minuto de cada frase
      const uri = await notaDeVozParaSaltar(grabacion);
      // Se reutiliza la fila del borrador si la hay (tarea_id es único)
      const id = await crearFeedbackInicial(evidencia.id, uri);
      setFeedbackId(id);
      const ia = await procesarAudioConIA(id);
      setTexto(ia.transcripcion ?? '');
      setResumenOriginal(ia.resumen_estructurado ?? null);
      setResumen(resumenEditableDe(ia.resumen_estructurado ?? null));
      setFrases(frasesDelResumen(ia.resumen_estructurado ?? null));
      setRutaAudio(uri);
      setDecision('pendiente');
      setAsistenteAbierto(true);
      setMensaje({ tipo: 'ok', texto: 'Revisa el texto y el resumen del asistente antes de enviarlo.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: 'No se pudo procesar la nota de voz: ' + textoDeError(e) });
    } finally {
      setFase('listo');
    }
  };

  // ---- Enviar ----
  const enviar = async () => {
    const final = texto.trim();
    if (!final) {
      setMensaje({ tipo: 'error', texto: 'Escribe o graba el feedback para la familia.' });
      return;
    }
    const aprobado = decision === 'aprobado';
    if (aprobado && !tieneResumen(resumen)) {
      setMensaje({ tipo: 'error', texto: 'El resumen aprobado no puede estar vacío.' });
      return;
    }
    setFase('enviando');
    setMensaje(null);
    try {
      if (feedbackId) {
        // Con nota de voz. Resumen aprobado: la familia ve el texto y el resumen.
        // Si no: ve solo el texto de la terapeuta (como «resumen escrito»).
        await actualizarFeedbackFinal(feedbackId, evidencia.id, {
          transcripcion: aprobado ? final : null,
          resumen_aprobado: aprobado,
          resumen_estructurado: aprobado ? resumenParaGuardar(resumen, frases) : resumenOriginal,
          resumen_escrito: aprobado ? null : final,
        });
      } else {
        // Solo texto escrito, sin nota de voz
        await enviarFeedback(evidencia.id, { texto: final });
      }
      onEnviado();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoDeError(e) });
      setFase('listo');
    }
  };

  const hayResumen = tieneResumen(resumen);
  const enviado = revisada ? evidencia.feedback : null;
  const resumenEnviado = enviado ? resumenEditableDe(enviado.resumen) : RESUMEN_VACIO;

  return (
    <View style={estilos.contenedor} testID="revision-evidencia">
      <View style={estilos.detalle}>
        {/* Identificación */}
        <View style={estilos.bloqueCabecera}>
          <View style={estilos.identificacion}>
            <Text style={estilos.titulo}>{evidencia.titulo}</Text>
            <EstadoPastilla estado={evidencia.estado} grande />
          </View>
          <Text style={textos.cuerpo}>
            {evidencia.nino}
            {evidencia.identificador ? ` · Paciente #${evidencia.identificador}` : ''} · Tarea #{evidencia.numero} ·{' '}
            {enviadaEl(evidencia.fechaEnvio, hoy)}
          </Text>
        </View>

        <VideoEvidencia ruta={evidencia.videoUrl} />

        <View style={estilos.seccion}>
          <View style={estilos.pestanas} accessibilityRole="tablist">
            <BotonPestana texto="Overview" activa={pestana === 'overview'} onPress={() => setPestana('overview')} />
            <BotonPestana texto="Feedback" activa={pestana === 'feedback'} onPress={() => setPestana('feedback')} />
            {/* De momento no funciona: se deja para más adelante */}
            <BotonPestana texto="Comentarios" activa={false} desactivada />
          </View>

          {pestana === 'overview' ? (
            <>
              <CampoLectura etiqueta="Descripción e instrucciones" texto={evidencia.instrucciones ?? 'Sin instrucciones.'} alto />
              <CampoLectura etiqueta="Módulo" texto={evidencia.modulo} />
            </>
          ) : (
            <>
              <View style={estilos.bloque}>
                <Text style={textos.tituloSeccion}>La familia nos cuenta</Text>
                <View style={estilos.caja} testID="comentario-de-la-familia">
                  <Text style={[textos.cuerpo, !evidencia.comentarioFamilia && estilos.textoAyuda]}>
                    {evidencia.comentarioFamilia ?? 'La familia no ha escrito nada esta vez.'}
                  </Text>
                </View>
              </View>

              {revisada ? (
                <View style={estilos.bloque}>
                  <Text style={textos.cuerpo}>
                    Feedback enviado a la familia
                    {enviado?.enviadoEn ? ` · ${horaRelativa(enviado.enviadoEn, hoy)}` : ''}
                    {enviado?.audioUrl ? ' · con nota de voz' : ''}
                  </Text>
                  <View style={estilos.caja} testID="feedback-enviado">
                    <Text style={textos.cuerpo}>{textoDelFeedback(enviado) ?? 'Solo nota de voz, sin texto.'}</Text>
                  </View>
                </View>
              ) : (
                <>
                  <View style={estilos.bloque}>
                    <Text style={textos.cuerpo}>
                      Feedback para la familia <Text style={estilos.obligatorio}>*</Text>
                    </Text>
                    <View style={estilos.filaFeedback}>
                      <TextInput
                        testID="texto-feedback"
                        accessibilityLabel="Feedback para la familia"
                        style={[textos.cuerpo, estilos.entradaFeedback]}
                        multiline
                        placeholder="Escribe aquí tu feedback o grábalo con el micrófono: la IA lo transcribirá."
                        placeholderTextColor={colores.grisOscuro}
                        value={texto}
                        onChangeText={setTexto}
                        editable={fase === 'listo' && !grabando}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={grabando ? 'Parar la grabación y transcribir' : 'Grabar nota de voz'}
                        testID="boton-microfono"
                        disabled={fase !== 'listo'}
                        style={[estilos.microfono, grabando && estilos.microfonoGrabando]}
                        onPress={grabando ? pararYTranscribir : grabar}
                      >
                        {fase === 'procesando' ? (
                          <ActivityIndicator color={colores.blanco} />
                        ) : (
                          <Image source={require('../../../assets/kairos/microfono.svg')} style={estilos.icono24} contentFit="contain" />
                        )}
                      </Pressable>
                    </View>
                    {grabando ? (
                      <Text style={textos.cuerpo} testID="grabando">
                        Grabando {minutos(estadoGrabadora.durationMillis)} · pulsa el micrófono para terminar
                      </Text>
                    ) : null}
                  </View>
                  {mensaje ? <Aviso tipo={mensaje.tipo} texto={mensaje.texto} /> : null}
                  <BotonPrincipal
                    testID="boton-enviar-feedback"
                    texto={fase === 'enviando' ? 'Enviando…' : 'Enviar feedback y marcar revisada'}
                    desactivado={ocupado || sinFeedback}
                    onPress={enviar}
                  />
                </>
              )}
            </>
          )}
        </View>
      </View>

      {/* Asistente de IA (desplegable) */}
      <View style={estilos.asistente}>
        <View style={estilos.cabeceraAsistente}>
          <View style={estilos.iconoIA}>
            <Image source={require('../../../assets/kairos/ia-magia.svg')} style={estilos.icono26} contentFit="contain" />
          </View>
          <View style={estilos.flex}>
            <Text style={textos.tituloSeccion}>Asistente de IA</Text>
            <Text style={textos.cuerpo}>A tu servicio</Text>
          </View>
          {asistenteAbierto && !revisada && hayResumen ? (
            <>
              <BotonDecision
                tipo="descartado"
                activa={decision === 'descartado'}
                apagada={decision === 'aprobado'}
                onPress={() => setDecision((d) => (d === 'descartado' ? 'pendiente' : 'descartado'))}
              />
              <BotonDecision
                tipo="aprobado"
                activa={decision === 'aprobado'}
                apagada={decision === 'descartado'}
                onPress={() => setDecision((d) => (d === 'aprobado' ? 'pendiente' : 'aprobado'))}
              />
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={asistenteAbierto ? 'Ocultar el asistente de IA' : 'Mostrar el asistente de IA'}
            accessibilityState={{ expanded: asistenteAbierto }}
            testID="desplegar-asistente"
            onPress={() => setAsistenteAbierto((a) => !a)}
          >
            <Image
              source={require('../../../assets/kairos/desplegar.svg')}
              style={[estilos.iconoDesplegar, asistenteAbierto && estilos.girado]}
              contentFit="contain"
            />
          </Pressable>
        </View>

        {asistenteAbierto ? (
          <View style={estilos.cuerpoAsistente} testID="cuerpo-asistente">
            {revisada ? (
              tieneResumen(resumenEnviado) ? (
                <>
                  <Text style={textos.cuerpo}>
                    {enviado?.resumenAprobado
                      ? 'Resumen aprobado: la familia lo ve junto a tu feedback.'
                      : 'Este resumen se descartó: la familia no lo ve.'}
                  </Text>
                  <ResumenLectura resumen={resumenEnviado} />
                </>
              ) : (
                <Text style={textos.cuerpo}>Esta práctica no tiene resumen del asistente.</Text>
              )
            ) : hayResumen ? (
              <>
                <Text style={textos.cuerpo} testID="estado-resumen">
                  {decision === 'aprobado'
                    ? 'Resumen aprobado: la familia lo verá junto a tu feedback.'
                    : decision === 'descartado'
                      ? 'Resumen descartado: la familia solo verá tu texto.'
                      : 'Puedes corregir el resumen. Apruébalo (✓) para que la familia lo vea o descártalo (✕).'}
                </Text>
                {frases ? (
                  <ResumenEditableConMomentos
                    apartados={SECCIONES_RESUMEN}
                    resumen={resumen}
                    frases={frases}
                    rutaAudio={rutaAudio}
                    editable={fase === 'listo' && decision !== 'descartado'}
                    descartado={decision === 'descartado'}
                    onCambiarTexto={(clave, t) => setResumen((r) => ({ ...r, [clave]: t }))}
                    onCambiarFrase={(clave, i, t) => {
                      const nuevas = frases[clave].map((f, j) => (j === i ? { ...f, texto: t } : f));
                      setFrases({ ...frases, [clave]: nuevas });
                      setResumen((r) => ({ ...r, [clave]: textoDeFrases(nuevas) }));
                    }}
                  />
                ) : (
                <>
                {SECCIONES_RESUMEN.map(({ clave, titulo }) => (
                  <View key={clave} style={estilos.apartado}>
                    <Text style={estilos.tituloApartado}>{titulo}</Text>
                    <TextInput
                      testID={`resumen-${clave}`}
                      accessibilityLabel={titulo}
                      style={[textos.cuerpo, estilos.entradaResumen, decision === 'descartado' && estilos.descartado]}
                      multiline
                      value={resumen[clave]}
                      onChangeText={(t) => setResumen((r) => ({ ...r, [clave]: t }))}
                      editable={fase === 'listo' && decision !== 'descartado'}
                    />
                  </View>
                ))}
                </>
                )}
              </>
            ) : (
              <Text style={textos.cuerpo}>
                Graba tu feedback con el micrófono y aquí aparecerá un resumen para la familia: punto fuerte, a mejorar y
                foco de esta semana.
              </Text>
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
};

// ---- Piezas ----

// El vídeo está en un bucket privado: se pide una URL temporal al abrir la práctica
const VideoEvidencia = ({ ruta }: { ruta: string | null }) => {
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    setUri(null);
    setError(null);
    if (ruta) {
      obtenerUrlVideo(ruta)
        .then((u) => activo && setUri(u))
        .catch((e) => activo && setError(textoDeError(e)));
    }
    return () => {
      activo = false;
    };
  }, [ruta]);

  return (
    <View style={estilos.video} testID="video-evidencia">
      {!ruta ? (
        <Text style={textos.cuerpo}>La familia no ha adjuntado vídeo.</Text>
      ) : error ? (
        <Text style={textos.cuerpo}>{error}</Text>
      ) : uri ? (
        <Video
          source={{ uri }}
          style={estilos.rellenoVideo}
          videoStyle={estilos.rellenoVideo}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay={false}
        />
      ) : (
        <ActivityIndicator color={colores.texto} />
      )}
    </View>
  );
};

const BotonPestana = ({
  texto,
  activa,
  desactivada,
  onPress,
}: {
  texto: string;
  activa: boolean;
  desactivada?: boolean;
  onPress?: () => void;
}) => (
  <Pressable
    accessibilityRole="tab"
    accessibilityState={{ selected: activa, disabled: !!desactivada }}
    disabled={desactivada}
    testID={`pestana-revision-${texto.toLowerCase()}`}
    style={[estilos.pestana, activa && estilos.pestanaActiva]}
    onPress={onPress}
  >
    <Text style={textos.cuerpo}>{texto}</Text>
  </Pressable>
);

const BotonDecision = ({
  tipo,
  activa,
  apagada,
  onPress,
}: {
  tipo: 'aprobado' | 'descartado';
  activa: boolean;
  apagada: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={tipo === 'aprobado' ? 'Aprobar el resumen' : 'Descartar el resumen'}
    accessibilityState={{ selected: activa }}
    testID={tipo === 'aprobado' ? 'aprobar-resumen' : 'descartar-resumen'}
    style={[estilos.botonDecision, apagada && estilos.apagada]}
    onPress={onPress}
  >
    <Image
      source={
        tipo === 'aprobado'
          ? require('../../../assets/kairos/aprobar-circulo.svg')
          : require('../../../assets/kairos/descartar-circulo.svg')
      }
      style={estilos.iconoDecision}
      contentFit="contain"
    />
  </Pressable>
);

const CampoLectura = ({ etiqueta, texto, alto }: { etiqueta: string; texto: string; alto?: boolean }) => (
  <View style={estilos.bloquePequeno}>
    <Text style={textos.cuerpo}>{etiqueta}</Text>
    <View style={[estilos.caja, estilos.cajaLectura, alto && estilos.cajaAlta]}>
      <Text style={textos.cuerpo}>{texto}</Text>
    </View>
  </View>
);

const ResumenLectura = ({ resumen }: { resumen: ResumenEditable }) => (
  <>
    {SECCIONES_RESUMEN.filter(({ clave }) => resumen[clave].trim()).map(({ clave, titulo }) => (
      <View key={clave} style={estilos.apartado}>
        <Text style={estilos.tituloApartado}>{titulo}</Text>
        {puntosDe(resumen[clave]).map((p, i) => (
          <Text key={i} style={textos.cuerpo}>
            {'•  '}
            {p}
          </Text>
        ))}
      </View>
    ))}
  </>
);

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  contenedor: { borderRadius: 32, backgroundColor: colores.azul, overflow: 'hidden' },
  detalle: { gap: 40, paddingHorizontal: 24, paddingVertical: 32, borderRadius: 32, backgroundColor: colores.blanco },
  bloqueCabecera: { gap: 8 },
  identificacion: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  titulo: { flex: 1, fontFamily: fuentes.semibold, fontSize: 32, color: colores.texto },
  video: {
    height: 300,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#D9EAF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rellenoVideo: { width: '100%', height: '100%' },
  seccion: { gap: 24 },
  pestanas: { flexDirection: 'row', gap: 16 },
  pestana: {
    width: 157,
    flexShrink: 1, // en pantallas estrechas (móvil, UT 1797) las tres caben en el ancho
    height: 49,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.blanco,
  },
  pestanaActiva: { borderColor: colores.verde },
  bloque: { gap: 16 },
  bloquePequeno: { gap: 8 },
  caja: { padding: 16, borderRadius: 8, borderWidth: 1, borderColor: colores.gris },
  cajaLectura: { padding: 14 },
  cajaAlta: { minHeight: 106 },
  textoAyuda: { color: colores.grisOscuro },
  obligatorio: { fontFamily: fuentes.bold, color: colores.naranja },
  filaFeedback: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  entradaFeedback: {
    flex: 1,
    height: 195,
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
    textAlignVertical: 'top',
  },
  microfono: {
    width: 55,
    height: 55,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.negro,
  },
  microfonoGrabando: { backgroundColor: colores.naranja },
  icono24: { width: 24, height: 24 },
  asistente: { paddingHorizontal: 40, paddingTop: 16, paddingBottom: 40, gap: 24 },
  cabeceraAsistente: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16 },
  iconoIA: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.negro,
  },
  icono26: { width: 26, height: 26 },
  iconoDesplegar: { width: 42, height: 42 },
  girado: { transform: [{ rotate: '180deg' }] },
  botonDecision: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  iconoDecision: { width: 42, height: 42 },
  apagada: { opacity: 0.35 },
  cuerpoAsistente: { gap: 24 },
  apartado: { gap: 8 },
  tituloApartado: { fontFamily: fuentes.bold, fontSize: 20, color: colores.texto },
  entradaResumen: {
    minHeight: 48,
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
    textAlignVertical: 'top',
  },
  descartado: { opacity: 0.5 },
});
