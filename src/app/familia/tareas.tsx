import React, { useState, useEffect, useRef } from 'react';
import { ReproductorVideoGuia } from '../../components/ReproductorVideoGuia';
import * as ExpoRouter from 'expo-router';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, Alert, Platform, Modal, Pressable } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { obtenerTodosLosPacientes, enviarPractica } from '../../services/tareasService';
import {
  PracticaFamilia,
  esFeedbackNuevo,
  tieneNovedad,
  obtenerPracticasDelPaciente,
  practicaConFeedbackMasReciente,
  ordenarPorFechaAsignacion,
  textoEstado,
} from '../../services/panelFamiliaService';
import { marcarPracticaVistaPorLaFamilia } from '../../services/novedadesService';
import { esUltimoDiaDePlazo, estaTareaVencida, formatearFechaLimite } from '../../services/plazoTareaService';
import { FeedbackDePractica } from '../../components/FeedbackDePractica';
import { RepetirPractica } from '../../components/RepetirPractica';
import { EscucharInstrucciones } from '../../components/EscucharInstrucciones';
import { MarcaInsignias, RachaFamilia } from '../../components/RachaFamilia';
import { calcularRacha, insigniasPorPractica } from '../../services/rachaService';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import { DetallePractica, TonoEstado } from '../../components/kairos/DetallePractica';
import { BarraFiltros, BotonPrincipal, BotonSecundario, CampoTexto, VentanaKairos } from '../../components/kairos/Comunes';
import { AvisoUltimoDia } from '../../components/kairos/BloquesInicioFamilia';
import {
  PestanaTareas,
  PestanasTareasFamilia,
  TarjetaFeedbackReciente,
  TarjetaPracticaFamilia,
  filtrarPracticas,
  pestanaDePractica,
} from '../../components/kairos/ListaTareasFamilia';
import { colores, fuentes, textos } from '../../tema/kairos';
import { useSesionFamiliaOpcional } from '../../sesion/SesionFamilia';
import { useEsMovil } from '../../hooks/useEsMovil';

// Helper compatible con Web y Móvil para mostrar alertas y notificaciones
const mostrarAlerta = (titulo: string, mensaje?: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${titulo}${mensaje ? `\n\n${mensaje}` : ''}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
};

const formatearSegundos = (segundos: number) => {
  const min = Math.floor(segundos / 60);
  const sec = segundos % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
};

// Pestaña «Mis tareas»: conserva exactamente el panel principal de tareas anterior sin modificar su lógica.
export default function MisTareasFamilia() {
  const router = ExpoRouter.useRouter();
  const params =
    typeof ExpoRouter.useLocalSearchParams === 'function'
      ? ExpoRouter.useLocalSearchParams<{ tareaId?: string; moduloId?: string }>()
      : {};
  const sesion = useSesionFamiliaOpcional();
  // Vista previa de la cámara al grabar: en el móvil ocupa más alto (hasta la mitad y algo de la pantalla) para verse bien
  const esMovil = useEsMovil();

  const [pacientesLocal, setPacientesLocal] = useState<any[]>([]);
  const [pacienteLocal, setPacienteLocal] = useState<string | null>(null);
  const [cargandoLocal, setCargandoLocal] = useState(!sesion);

  const pacientes = sesion ? sesion.pacientes : pacientesLocal;
  const pacienteActual = sesion ? sesion.pacienteActual : pacienteLocal;
  const cargando = sesion ? sesion.cargando : cargandoLocal;

  // Pestaña de la lista: pendientes, enviadas, con feedback o el historial (UT 1138: todas, en orden cronológico)
  const [pestana, setPestana] = useState<PestanaTareas>('pendientes');
  const [busqueda, setBusqueda] = useState('');
  // Desde «Mis módulos» del inicio se llega con ?moduloId=…: la lista muestra solo ese módulo hasta quitar el filtro
  const [filtroModulo, setFiltroModulo] = useState<string | null>(params.moduloId ?? null);
  // Desde la tarjeta «Último feedback» la práctica se abre en su pestaña «Feedback»
  const [abrirEnFeedback, setAbrirEnFeedback] = useState(false);
  const [tareas, setTareas] = useState<PracticaFamilia[]>([]);
  const [tareaSeleccionada, setTareaSeleccionada] = useState<string | null>(null);
  // UT 1139: al abrir una práctica se marca como vista, pero su feedback sigue señalado como nuevo mientras
  // esté abierta (la pestaña «Feedback» lleva su punto); al volver a abrirla más tarde ya no lo está
  const [feedbackNuevoAlAbrir, setFeedbackNuevoAlAbrir] = useState<string | null>(null);
  const practicaVistaRef = useRef<string | null>(null);
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<{
    uri: string;
    name: string;
    tipo?: 'archivo' | 'grabacion';
  } | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Lo que la familia le cuenta a la terapeuta al enviar (opcional): lo ve en «La familia nos cuenta»
  const [comentarioFamilia, setComentarioFamilia] = useState('');
  // Aviso dentro de la pestaña «Tarea» (en lugar de las alertas del navegador): vídeo adjuntado o algún error
  const [avisoTarea, setAvisoTarea] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [grabandoNativo, setGrabandoNativo] = useState(false);

  // Estados para grabación y modal de notificación
  const [modalNotificacionVisible, setModalNotificacionVisible] = useState(false);
  const [grabandoEnWeb, setGrabandoEnWeb] = useState(false);
  // Con la cámara frontal la vista previa se muestra como un espejo (como la cámara del teléfono); el vídeo grabado no se voltea
  const [camaraFrontal, setCamaraFrontal] = useState(true);
  const [tiempoGrabacion, setTiempoGrabacion] = useState(0);

  const mediaRecorderRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const chunksRef = useRef<any[]>([]);
  const videoWebRef = useRef<any>(null);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    if (sesion) return;
    const cargarPacientes = async () => {
      try {
        const datos = await obtenerTodosLosPacientes();
        setPacientesLocal(datos || []);
        if (datos && datos.length > 0) setPacienteLocal(datos[0].id);
      } catch (error: any) {
        mostrarAlerta('Error', error.message);
      } finally {
        setCargandoLocal(false);
      }
    };
    cargarPacientes();
  }, [sesion]);

  useEffect(() => {
    if (pacienteActual) {
      cargarTareas();
    }
  }, [pacienteActual]);

  useEffect(() => {
    setFiltroModulo(params.moduloId ?? null);
  }, [params.moduloId]);

  // Con el filtro de un módulo, se abre la primera pestaña que tenga prácticas de ese módulo
  useEffect(() => {
    if (!filtroModulo) return;
    const delModulo = tareas.filter((t) => t.modulos?.id === filtroModulo);
    if (delModulo.length === 0) return;
    const orden: Exclude<PestanaTareas, 'historial'>[] = ['pendientes', 'enviadas', 'feedback'];
    const primera = orden.find((clave) => delModulo.some((t) => pestanaDePractica(t) === clave));
    if (primera) setPestana(primera);
  }, [filtroModulo, tareas]);

  // Si venimos desde «Inicio» pulsando una tarea concreta, la abrimos automáticamente
  useEffect(() => {
    if (params.tareaId && tareas.some((t) => t.id === params.tareaId)) {
      setTareaSeleccionada(params.tareaId);
    }
  }, [params.tareaId, tareas]);

  // UT 1139: abrir una práctica (desde la lista o desde «Inicio») la marca como vista por la familia
  useEffect(() => {
    if (!tareaSeleccionada) {
      practicaVistaRef.current = null;
      setFeedbackNuevoAlAbrir(null);
      return;
    }
    const tarea = tareas.find((t) => t.id === tareaSeleccionada);
    if (!tarea || practicaVistaRef.current === tareaSeleccionada) return;
    practicaVistaRef.current = tareaSeleccionada;
    setFeedbackNuevoAlAbrir(esFeedbackNuevo(tarea) ? tarea.id : null);
    if (!tieneNovedad(tarea)) return;
    marcarPracticaVistaPorLaFamilia(tarea.id)
      .then((vistoEn) =>
        setTareas((actuales) => actuales.map((t) => (t.id === tarea.id ? { ...t, visto_por_familia_en: vistoEn } : t))),
      )
      // Si no se puede guardar el «visto», la práctica se abre igual: solo seguirá señalada como nueva
      .catch((e) => console.error('No se pudo marcar la práctica como vista:', e));
  }, [tareaSeleccionada, tareas]);

  // Asignar el stream al elemento de vídeo en Web cuando se abre la cámara
  useEffect(() => {
    if (grabandoEnWeb && videoWebRef.current && streamRef.current) {
      videoWebRef.current.srcObject = streamRef.current;
      videoWebRef.current.play().catch(() => {});
    }
  }, [grabandoEnWeb]);

  // Limpiar recursos al desmontar
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        try {
          streamRef.current.getTracks().forEach((track: any) => track.stop());
        } catch (e) {}
      }
    };
  }, []);

  // conservarAbierta: tras enviar el vídeo se recarga la lista pero se sigue en la misma práctica,
  // para que la familia vea que ha pasado a «Enviada»
  const cargarTareas = async ({ conservarAbierta = false }: { conservarAbierta?: boolean } = {}) => {
    if (!pacienteActual) return;
    try {
      // UT 1141: todas las prácticas del niño (pendientes, enviadas y con feedback)
      const datos = await obtenerPracticasDelPaciente(pacienteActual);
      setTareas(datos || []);
      if (!conservarAbierta) setTareaSeleccionada(null);
      setArchivoSeleccionado(null);
      setComentarioFamilia('');
      setAvisoTarea(null);
    } catch (error: any) {
      mostrarAlerta('Error', error.message);
    }
  };

  // Abrir el selector de archivos del dispositivo/PC
  const seleccionarArchivo = async () => {
    try {
      const resultado = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (!resultado.canceled && resultado.assets && resultado.assets.length > 0) {
        const file = resultado.assets[0];
        setArchivoSeleccionado({
          uri: file.uri,
          name: file.name,
          tipo: 'archivo',
        });
        setAvisoTarea(null);
      }
    } catch (error) {
      setAvisoTarea({ tipo: 'error', texto: 'No se pudo seleccionar el archivo. Inténtalo de nuevo.' });
    }
  };

  // Muestra la notificación de activación de cámara
  const solicitarGrabarVideo = () => {
    setModalNotificacionVisible(true);
    // Para plataformas nativas y tests que escuchan Alert.alert
    Alert.alert(
      'Activar cámara',
      'Se va a activar la cámara para comenzar a grabar el vídeo de la tarea.',
      [
        {
          text: 'Cancelar',
          style: 'cancel',
          onPress: () => setModalNotificacionVisible(false),
        },
        {
          text: 'Activar cámara',
          onPress: () => {
            setModalNotificacionVisible(false);
            ejecutarGrabacion();
          },
        },
      ]
    );
  };

  const confirmarYGrabarDesdeModal = () => {
    setModalNotificacionVisible(false);
    ejecutarGrabacion();
  };

  // Ejecuta la grabación según el entorno (Web o Nativo móvil)
  const ejecutarGrabacion = async () => {
    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      await iniciarGrabacionWeb();
    } else {
      await iniciarGrabacionNativa();
    }
  };

  // Grabación en Web usando la webcam del navegador
  const iniciarGrabacionWeb = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      streamRef.current = stream;
      // Cámara trasera = sin espejo; la frontal y las webcams (sin dato) = espejo
      const ajustes = stream.getVideoTracks?.()[0]?.getSettings?.() ?? {};
      setCamaraFrontal(ajustes.facingMode !== 'environment');
      setGrabandoEnWeb(true);
      setTiempoGrabacion(0);
      chunksRef.current = [];

      let mimeType = 'video/webm';
      if (typeof MediaRecorder !== 'undefined') {
        if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
          mimeType = 'video/webm;codecs=vp9';
        } else if (MediaRecorder.isTypeSupported('video/mp4')) {
          mimeType = 'video/mp4';
        }
      }

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event: any) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start(250);

      timerRef.current = setInterval(() => {
        setTiempoGrabacion((prev) => prev + 1);
      }, 1000);
    } catch (error: any) {
      console.error('Error al iniciar cámara en web:', error);
      setAvisoTarea({
        tipo: 'error',
        texto: 'No se pudo activar la cámara. Asegúrate de permitir el acceso a la cámara en el navegador.',
      });
      detenerGrabacionWeb(false);
    }
  };

  const detenerGrabacionWeb = (guardar: boolean = true) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = () => {
        if (guardar && chunksRef.current.length > 0) {
          const mime = mediaRecorderRef.current?.mimeType || 'video/webm';
          const ext = mime.includes('mp4') ? 'mp4' : 'webm';
          const blob = new Blob(chunksRef.current, { type: mime });
          const videoUrl = URL.createObjectURL(blob);
          const nombreVideo = `video_grabado_${Date.now()}.${ext}`;

          setArchivoSeleccionado({
            uri: videoUrl,
            name: nombreVideo,
            tipo: 'grabacion',
          });

          setAvisoTarea({ tipo: 'ok', texto: 'Vídeo adjuntado. Ya puedes enviarlo con «Enviar evidencia».' });
        }
        chunksRef.current = [];
      };

      mediaRecorderRef.current.stop();
    }

    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((track: any) => track.stop());
      } catch (e) {}
      streamRef.current = null;
    }

    setGrabandoEnWeb(false);
  };

  // Grabación en iOS / Android nativo mediante expo-image-picker
  const iniciarGrabacionNativa = async () => {
    try {
      if (Platform.OS !== 'web') {
        const permisoCamara = await ImagePicker.requestCameraPermissionsAsync();

        if (!permisoCamara.granted) {
          setAvisoTarea({ tipo: 'error', texto: 'Es necesario autorizar el acceso a la cámara para grabar el vídeo.' });
          return;
        }
      }

      setGrabandoNativo(true);
      const resultado = await ImagePicker.launchCameraAsync({
        mediaTypes: ['videos'],
        allowsEditing: true,
        quality: 1,
      });

      if (!resultado.canceled && resultado.assets && resultado.assets.length > 0) {
        const video = resultado.assets[0];
        let nombreVideo = video.fileName;
        if (!nombreVideo) {
          const partes = video.uri.split('/');
          const ultimaParte = partes[partes.length - 1];
          nombreVideo =
            ultimaParte && ultimaParte.includes('.') ? ultimaParte : `grabacion_${Date.now()}.mp4`;
        }

        setArchivoSeleccionado({
          uri: video.uri,
          name: nombreVideo,
          tipo: 'grabacion',
        });

        setAvisoTarea({ tipo: 'ok', texto: 'Vídeo adjuntado. Ya puedes enviarlo con «Enviar evidencia».' });
      }
    } catch (error) {
      setAvisoTarea({ tipo: 'error', texto: 'No se pudo activar la cámara o grabar el vídeo.' });
    } finally {
      setGrabandoNativo(false);
    }
  };

  const manejarEnvioVideo = async (tareaId: string) => {
    const tareaActual = tareas.find((t) => t.id === tareaId);
    if (tareaActual && estaTareaVencida(tareaActual)) {
      setAvisoTarea({ tipo: 'error', texto: 'El plazo para realizar esta tarea ya ha pasado y no se puede enviar.' });
      return;
    }

    if (!archivoSeleccionado) {
      setAvisoTarea({ tipo: 'error', texto: 'Adjunta un archivo o graba un vídeo antes de enviar.' });
      return;
    }

    setEnviando(true);
    try {
      // IMPORTANTE: Le pasamos la URI real para que el servicio pueda extraer el archivo físico
      if (tareaActual?.fecha_limite) {
        await enviarPractica(tareaId, archivoSeleccionado.uri, comentarioFamilia, tareaActual.fecha_limite);
      } else {
        await enviarPractica(tareaId, archivoSeleccionado.uri, comentarioFamilia);
      }
      // Al recargar, la práctica pasa a «Enviada» y la pestaña muestra «¡Buen trabajo!»
      await cargarTareas({ conservarAbierta: true });
    } catch (error: any) {
      setAvisoTarea({ tipo: 'error', texto: error?.message || 'No se pudo enviar la práctica. Inténtalo de nuevo.' });
    } finally {
      setEnviando(false);
    }
  };

  const estaGrabando = grabandoNativo || grabandoEnWeb;

  // Lista de «Mis tareas» (interfaz KAIRÓS): pestañas por estado, buscador y filtro por módulo
  const masReciente = practicaConFeedbackMasReciente(tareas);
  const tareasUltimoDia = tareas.filter((t) => esUltimoDiaDePlazo(t));
  // UT 1449: racha semanal e insignias, calculadas con las mismas prácticas. Se ven en el historial,
  // de forma discreta: el resumen arriba y cada insignia marcada en la práctica donde se consiguió
  const racha = calcularRacha(tareas);
  const insigniasDePractica = insigniasPorPractica(racha);
  const nombreNino = pacientes.find((p) => p.id === pacienteActual)?.nombre_nino;

  // «Tarea #N»: orden de encargo entre todas las prácticas del niño, de la más antigua a la más nueva
  const numeroDe = new Map(
    [...ordenarPorFechaAsignacion(tareas)].reverse().map((t, i) => [t.id, i + 1] as const),
  );

  const moduloFiltrado = filtroModulo ? tareas.find((t) => t.modulos?.id === filtroModulo)?.modulos ?? null : null;
  const delModulo = moduloFiltrado ? tareas.filter((t) => t.modulos?.id === moduloFiltrado.id) : tareas;
  const visibles = filtrarPracticas(delModulo, busqueda);
  const dePestana = (clave: Exclude<PestanaTareas, 'historial'>) => visibles.filter((t) => pestanaDePractica(t) === clave);
  const listas = {
    // Las vencidas, que ya no se pueden hacer, al final de las pendientes
    pendientes: ordenarPorFechaAsignacion(dePestana('pendientes')).sort(
      (x, y) => Number(estaTareaVencida(x)) - Number(estaTareaVencida(y)),
    ),
    enviadas: ordenarPorFechaAsignacion(dePestana('enviadas')),
    feedback: ordenarPorFechaAsignacion(dePestana('feedback')),
    historial: ordenarPorFechaAsignacion(visibles),
  };
  const cuentas = { pendientes: listas.pendientes.length, enviadas: listas.enviadas.length, feedback: listas.feedback.length };
  const conNovedades = {
    pendientes: listas.pendientes.some(tieneNovedad),
    feedback: listas.feedback.some(tieneNovedad),
  };

  const abrirPractica = (id: string, enFeedback = false) => {
    setTareaSeleccionada(id);
    setAvisoTarea(null);
    setAbrirEnFeedback(enFeedback);
    setArchivoSeleccionado(null);
    setComentarioFamilia('');
  };

  const volverALaLista = () => {
    setTareaSeleccionada(null);
    setAvisoTarea(null);
    setAbrirEnFeedback(false);
    setArchivoSeleccionado(null);
    setComentarioFamilia('');
  };

  // UT 1764: la práctica abierta, con la tarjeta del material y las pestañas «Tarea» y «Feedback»
  const vistaDePractica = (tarea: PracticaFamilia) => {
    const modulo = tarea.modulos;
    const vencida = estaTareaVencida(tarea);
    const ultimoDia = esUltimoDiaDePlazo(tarea);
    const fechaLimiteTexto = formatearFechaLimite(tarea.fecha_limite);
    const materialesTexto = Array.isArray(modulo?.ideas_materiales)
      ? modulo.ideas_materiales.join(', ')
      : modulo?.ideas_materiales || 'No especificados';
    const tono: TonoEstado = vencida
      ? 'vencida'
      : tarea.estado === 'completada'
      ? 'enviada'
      : tarea.estado === 'evaluada'
      ? 'feedback'
      : 'pendiente';

    // El feedback solo se enseña cuando la terapeuta ya lo ha enviado («Con feedback»): mientras la práctica
    // está «Enviada», la fila de feedback es un borrador y la familia no debe verlo ni oírlo
    const feedbackVisible = tarea.estado === 'evaluada' && tarea.feedback ? tarea.feedback : null;
    const feedbackNuevo = !!feedbackVisible && feedbackNuevoAlAbrir === tarea.id;
    const enviadaEl = tarea.fecha_envio ? ` el ${new Date(tarea.fecha_envio).toLocaleDateString('es-ES')}` : '';
    const subtituloPartes = [
      tarea.fecha_asignacion ? `Asignada el ${new Date(tarea.fecha_asignacion).toLocaleDateString('es-ES')}` : null,
      fechaLimiteTexto ? `Límite: ${fechaLimiteTexto}` : null,
    ].filter(Boolean);

    return (
      <DetallePractica
        key={tarea.id}
        titulo={modulo?.titulo || 'Módulo asignado'}
        subtitulo={subtituloPartes.length > 0 ? subtituloPartes.join(' · ') : undefined}
        textoEstado={vencida ? 'Plazo vencido' : textoEstado(tarea.estado)}
        tonoEstado={tono}
        feedbackNuevo={feedbackNuevo}
        pestanaInicial={abrirEnFeedback ? 'feedback' : 'tarea'}
        onVolver={volverALaLista}
        material={
          <>
            <View style={styles.bloque}>
              <Text style={styles.label}>Vídeo guía</Text>
              <ReproductorVideoGuia url={modulo?.video_guia_url} />
            </View>
            <View style={styles.bloque}>
              <Text style={styles.label}>Objetivo</Text>
              <Text style={textos.cuerpo}>{modulo?.objetivo || 'Sin objetivo'}</Text>
            </View>
            <View style={styles.bloque}>
              <Text style={styles.label}>Ideas de materiales</Text>
              <Text style={textos.cuerpo}>{materialesTexto}</Text>
            </View>
            {/* UT 1406: las instrucciones de la terapeuta, con botón para escucharlas */}
            {tarea.instrucciones?.trim() ? (
              <EscucharInstrucciones texto={tarea.instrucciones} audioRuta={tarea.instrucciones_audio} />
            ) : null}
          </>
        }
        tarea={
          vencida ? (
            <View style={styles.cajaPlazoVencido} testID="aviso-plazo-vencido">
              <Text style={styles.tituloPlazoVencido}>Plazo finalizado</Text>
              <Text style={textos.cuerpo}>
                {`La fecha límite para realizar esta tarea era el ${fechaLimiteTexto}. Como ya ha pasado el plazo, ya no es posible adjuntar vídeo ni enviarla.`}
              </Text>
            </View>
          ) : tarea.estado === 'pendientes' ? (
            <>
              {ultimoDia ? (
                <View style={styles.avisoUltimoDiaCaja} testID="aviso-ultimo-dia-detalle">
                  <Text style={textos.cuerpoSemibold}>Hoy es el último día para hacer esta tarea</Text>
                  <Text style={textos.cuerpo}>{`La fecha límite es hoy, ${fechaLimiteTexto}. Envíala antes de que acabe el día.`}</Text>
                </View>
              ) : null}
              <Text style={textos.tituloSeccion}>Comparte cómo ha ido</Text>
              <Text style={textos.cuerpo}>Graba o adjunta un vídeo de la práctica para tu terapeuta.</Text>

              <View style={styles.filaBotones}>
                <View style={styles.celdaBoton}>
                  <BotonSecundario
                    color={colores.verde}
                    testID="boton-adjuntar-archivo"
                    texto={
                      archivoSeleccionado && archivoSeleccionado.tipo === 'archivo' ? 'Cambiar archivo' : 'Adjuntar archivo'
                    }
                    onPress={seleccionarArchivo}
                    desactivado={estaGrabando || enviando}
                  />
                </View>
                <View style={styles.celdaBoton}>
                  <BotonSecundario
                    color={colores.verde}
                    testID="boton-grabar-video"
                    texto={
                      estaGrabando
                        ? 'Grabando…'
                        : archivoSeleccionado && archivoSeleccionado.tipo === 'grabacion'
                        ? 'Grabar de nuevo'
                        : 'Grabar vídeo'
                    }
                    onPress={solicitarGrabarVideo}
                    desactivado={estaGrabando || enviando}
                  />
                </View>
              </View>

              {archivoSeleccionado ? (
                <View style={styles.contenedorArchivoSeleccionado} testID="archivo-adjunto">
                  <Text style={[textos.cuerpo, styles.flex]} numberOfLines={2}>
                    {archivoSeleccionado.tipo === 'grabacion' ? 'Vídeo grabado: ' : 'Archivo adjunto: '}
                    <Text style={textos.cuerpoSemibold}>{archivoSeleccionado.name}</Text>
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Quitar el archivo adjunto"
                    hitSlop={8}
                    style={styles.botonQuitar}
                    onPress={() => {
                      setArchivoSeleccionado(null);
                      setAvisoTarea(null);
                    }}
                  >
                    <Text style={[textos.cuerpoSemibold, styles.textoQuitar]}>Quitar</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={[textos.micro, styles.textoAyuda]}>Sin vídeo adjunto todavía · Vídeo o foto de la práctica</Text>
              )}

              <CampoTexto
                etiqueta="Cuéntale a tu terapeuta cómo ha ido (opcional)"
                testID="comentario-familia"
                placeholder="Por ejemplo: qué le ha costado, qué le ha gustado…"
                multiline
                maxLength={1000}
                value={comentarioFamilia}
                onChangeText={setComentarioFamilia}
                editable={!enviando}
                style={styles.campoComentario}
              />

              {avisoTarea ? (
                <View
                  testID="aviso-tarea"
                  accessibilityLiveRegion="polite"
                  style={[styles.avisoTarea, avisoTarea.tipo === 'error' && styles.avisoTareaError]}
                >
                  <Text style={[textos.cuerpoSemibold, avisoTarea.tipo === 'error' && styles.textoAvisoError]}>{avisoTarea.texto}</Text>
                </View>
              ) : null}

              <BotonPrincipal
                testID="boton-enviar-evidencia"
                texto={enviando ? 'Enviando...' : 'Enviar evidencia'}
                desactivado={enviando || estaGrabando || !archivoSeleccionado}
                onPress={() => manejarEnvioVideo(tarea.id)}
              />
            </>
          ) : (
            <>
              <Text style={textos.tituloSeccion}>¡Buen trabajo!</Text>
              <Text style={textos.cuerpo}>
                {`Práctica enviada${enviadaEl}. ${
                  feedbackVisible
                    ? 'Tu terapeuta ya te ha dado su feedback: lo tienes en la pestaña «Feedback».'
                    : 'Tu terapeuta la revisará y te dará feedback.'
                }`}
              </Text>
              {/* UT 1401: una práctica enviada (Enviada o Con feedback) se puede repetir: se abre la nueva para grabar */}
              <RepetirPractica
                practicaId={tarea.id}
                onRepetida={async (idNueva) => {
                  await cargarTareas();
                  setTareaSeleccionada(idNueva);
                }}
              />
            </>
          )
        }
        feedback={
          feedbackVisible ? (
            <>
              <Text style={textos.tituloSeccion}>Feedback de tu terapeuta</Text>
              <FeedbackDePractica feedback={feedbackVisible} />
            </>
          ) : (
            <>
              <Text style={textos.tituloSeccion}>Todavía no hay feedback</Text>
              <Text style={textos.cuerpo}>
                {vencida
                  ? 'Esta práctica no se realizó dentro del plazo límite, por lo que no dispone de feedback.'
                  : tarea.estado === 'pendientes'
                  ? 'Cuando envíes la práctica, tu terapeuta la revisará y aquí verás su feedback.'
                  : 'Tu terapeuta todavía está revisando la práctica. Cuando envíe su feedback, lo verás aquí.'}
              </Text>
            </>
          )
        }
      />
    );
  };

  // Ventanas de la grabación: la notificación de activar la cámara y la vista en vivo (web)
  const ventanasDeGrabacion = (
    <>
      {/* Aviso antes de abrir la cámara */}
      <VentanaKairos
        visible={modalNotificacionVisible}
        titulo="Activar la cámara"
        subtitulo="Graba la práctica para tu terapeuta"
        onCerrar={() => setModalNotificacionVisible(false)}
        testID="ventana-activar-camara"
      >
        <Text style={textos.cuerpo}>Se va a activar la cámara para comenzar a grabar el vídeo de la tarea.</Text>
        <View style={styles.filaBotones}>
          <View style={styles.celdaBoton}>
            <BotonSecundario texto="Cancelar" onPress={() => setModalNotificacionVisible(false)} />
          </View>
          <View style={styles.celdaBoton}>
            <BotonPrincipal testID="boton-activar-camara" texto="Activar y grabar" onPress={confirmarYGrabarDesdeModal} />
          </View>
        </View>
      </VentanaKairos>

      {/* Móvil (web): la cámara a pantalla completa */}
      <Modal
        visible={grabandoEnWeb && esMovil}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => detenerGrabacionWeb(false)}
      >
        {esMovil ? (
          // Móvil (UT 1797): la cámara ocupa toda la pantalla, como la cámara del teléfono
          <View style={styles.camaraPantallaCompleta} testID="camara-pantalla-completa">
            {Platform.OS === 'web' &&
              React.createElement('video', {
                ref: videoWebRef,
                autoPlay: true,
                playsInline: true,
                muted: true,
                style: {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  backgroundColor: '#000',
                  objectFit: 'cover',
                  transform: camaraFrontal ? 'scaleX(-1)' : 'none',
                },
              })}
            <View style={styles.camaraBarraSuperior}>
              <View style={styles.camaraPildora}>
                <View style={styles.puntoRojo} />
                <Text style={styles.camaraTextoPildora}>{formatearSegundos(tiempoGrabacion)}</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Cancelar grabación"
                style={styles.camaraBotonCancelar}
                onPress={() => detenerGrabacionWeb(false)}
              >
                <Text style={styles.camaraTextoCancelar}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.camaraBarraInferior}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Detener y adjuntar vídeo"
                testID="boton-detener-grabacion"
                style={styles.camaraDisparador}
                onPress={() => detenerGrabacionWeb(true)}
              >
                <View style={styles.camaraDisparadorInterior} />
              </TouchableOpacity>
              <Text style={styles.camaraAyuda}>Pulsa para detener y adjuntar el vídeo</Text>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* Escritorio: la cámara en una ventana KAIRÓS (pulsar fuera no cancela la grabación) */}
      {!esMovil ? (
        <VentanaKairos
          visible={grabandoEnWeb}
          titulo="Grabando la práctica"
          subtitulo="Cuando termines, pulsa «Detener y adjuntar vídeo»"
          onCerrar={() => detenerGrabacionWeb(false)}
          cerrarAlPulsarFuera={false}
          testID="ventana-grabando"
          icono={
            <View style={styles.pildoraGrabando}>
              <View style={styles.puntoRojo} />
              <Text style={textos.cuerpoSemibold}>{formatearSegundos(tiempoGrabacion)}</Text>
            </View>
          }
        >
          <View style={styles.contenedorVideo}>
            {Platform.OS === 'web' &&
              React.createElement('video', {
                ref: videoWebRef,
                autoPlay: true,
                playsInline: true,
                muted: true,
                style: {
                  width: '100%',
                  height: 360,
                  backgroundColor: '#000',
                  objectFit: 'cover',
                  transform: camaraFrontal ? 'scaleX(-1)' : 'none',
                },
              })}
          </View>
          <View style={styles.filaBotones}>
            <View style={styles.celdaBoton}>
              <BotonSecundario texto="Cancelar" onPress={() => detenerGrabacionWeb(false)} />
            </View>
            <View style={styles.celdaBoton}>
              <BotonPrincipal testID="boton-detener-grabacion-escritorio" texto="Detener y adjuntar vídeo" onPress={() => detenerGrabacionWeb(true)} />
            </View>
          </View>
        </VentanaKairos>
      ) : null}
    </>
  );

  if (cargando) {
    return (
      <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual} onPulsarPestanaActiva={volverALaLista}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colores.amarillo} />
        </View>
      </PantallaFamilia>
    );
  }

  // UT 1764: con una práctica abierta se ve ella sola, con «← Mis tareas» para volver a la lista
  const practicaAbierta = tareaSeleccionada ? tareas.find((t) => t.id === tareaSeleccionada) : undefined;
  if (practicaAbierta) {
    return (
      <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual} onPulsarPestanaActiva={volverALaLista}>
        {vistaDePractica(practicaAbierta)}
        {ventanasDeGrabacion}
      </PantallaFamilia>
    );
  }

  const lista = listas[pestana];
  const textoVacio = {
    pendientes: 'No tenéis tareas pendientes. ¡Buen trabajo!',
    enviadas: 'Todavía no habéis enviado ninguna práctica.',
    feedback: 'Todavía no hay feedback de vuestra terapeuta.',
    historial: 'Todavía no hay prácticas para este paciente.',
  }[pestana];

  return (
    <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual} onPulsarPestanaActiva={volverALaLista}>
      <View style={styles.container} testID="lista-mis-tareas">
        {/* Introducción y accesos a «Buscar feedbacks» y al calendario de hitos */}
        <View style={[styles.cabeceraLista, esMovil && styles.cabeceraListaMovil]}>
          <View style={styles.introduccion}>
            <Text accessibilityRole="header" style={esMovil ? textos.tituloMovil : textos.titulo}>Mis tareas</Text>
            <Text style={textos.cuerpo}>
              {nombreNino ? `Las prácticas de ${nombreNino}, un paso cada día.` : 'Vuestras prácticas, un paso cada día.'}
            </Text>
          </View>
          <View style={[styles.accesos, esMovil && styles.accesosMovil]}>
            <View style={esMovil ? styles.flex : undefined}>
              <BotonSecundario
                testID="boton-buscar-feedbacks"
                texto="Buscar feedbacks"
                onPress={() => router.push({ pathname: '/familia/buscar', params: { pacienteId: pacienteActual ?? '' } })}
              />
            </View>
            <View style={esMovil ? styles.flex : undefined}>
              <BotonSecundario
                testID="boton-calendario-hitos"
                texto={esMovil ? 'Calendario' : 'Calendario de hitos'}
                onPress={() => router.push({ pathname: '/familia/calendario', params: { pacienteId: pacienteActual ?? '' } })}
              />
            </View>
          </View>
        </View>

        {/* Recordatorio de último día de plazo (el mismo aviso que en «Inicio») */}
        <AvisoUltimoDia tareas={tareasUltimoDia} onAbrirTarea={(id) => abrirPractica(id)} />

        {/* El último feedback recibido, en pequeño: lleva a su práctica, a la pestaña «Feedback» */}
        {masReciente ? <TarjetaFeedbackReciente tarea={masReciente} onVer={() => abrirPractica(masReciente.id, true)} /> : null}

        <BarraFiltros busqueda={busqueda} onBuscar={setBusqueda} placeholder="Buscar por módulo o instrucciones…" />

        <PestanasTareasFamilia activa={pestana} cuentas={cuentas} conNovedades={conNovedades} onCambiar={setPestana} />

        {/* Desde «Mis módulos» del inicio: solo las prácticas de ese módulo */}
        {moduloFiltrado ? (
          <View style={styles.filtroModulo} testID="filtro-modulo">
            <Text style={textos.cuerpo}>
              {'Módulo: '}
              <Text style={textos.cuerpoSemibold}>{moduloFiltrado.titulo}</Text>
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quitar el filtro del módulo"
              testID="quitar-filtro-modulo"
              hitSlop={8}
              style={styles.quitarFiltro}
              onPress={() => setFiltroModulo(null)}
            >
              <Text style={textos.cuerpoSemibold}>✕</Text>
            </Pressable>
          </View>
        ) : null}

        {pestana === 'historial' ? <RachaFamilia resumen={racha} /> : null}

        {lista.length === 0 ? (
          <Text style={textos.cuerpo}>
            {busqueda.trim() && delModulo.some((t) => pestana === 'historial' || pestanaDePractica(t) === pestana)
              ? 'Ninguna práctica coincide con la búsqueda.'
              : textoVacio}
          </Text>
        ) : (
          <View style={styles.rejilla}>
            {lista.map((tarea) => (
              <View key={tarea.id} style={[styles.celda, esMovil && styles.celdaMovil]}>
                {pestana === 'historial' && insigniasDePractica[tarea.id] ? (
                  <MarcaInsignias insignias={insigniasDePractica[tarea.id]} />
                ) : null}
                <TarjetaPracticaFamilia tarea={tarea} numero={numeroDe.get(tarea.id) ?? 1} onPress={() => abrirPractica(tarea.id)} />
              </View>
            ))}
          </View>
        )}

        {ventanasDeGrabacion}
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: 24 },
  flex: { flex: 1 },
  // Lista de «Mis tareas» (KAIRÓS)
  cabeceraLista: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap', marginBottom: 16 },
  cabeceraListaMovil: { flexDirection: 'column', alignItems: 'stretch', gap: 16, marginBottom: 0 },
  introduccion: { gap: 12, flexShrink: 1 },
  accesos: { flexDirection: 'row', gap: 12 },
  accesosMovil: { gap: 8 },
  filtroModulo: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 12,
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: colores.amarilloSuave,
  },
  quitarFiltro: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  // Rejilla de tarjetas: dos columnas en escritorio, una en el móvil
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  celda: { width: '50%', paddingHorizontal: 8, paddingBottom: 16, gap: 4 },
  celdaMovil: { width: '100%' },
  campoComentario: { minHeight: 96, textAlignVertical: 'top' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 200 },
  // Avisos de plazo (mismo tono que el estado «Plazo vencido» y que el aviso de último día del inicio)
  avisoUltimoDiaCaja: { gap: 4, padding: 16, borderRadius: 16, backgroundColor: colores.amarilloSuave },
  cajaPlazoVencido: { gap: 8, padding: 24, borderRadius: 16, backgroundColor: '#FDECEA' },
  tituloPlazoVencido: { ...textos.tituloSeccion, color: '#B71C1C' },
  bloque: { gap: 6 },
  label: { ...textos.cuerpoGrande },
  filaBotones: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  celdaBoton: { flexGrow: 1, flexBasis: 180 },
  contenedorArchivoSeleccionado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 12,
    backgroundColor: colores.fondo,
  },
  botonQuitar: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  textoQuitar: { color: colores.naranja },
  textoAyuda: { color: colores.grisOscuro },
  avisoTarea: { padding: 16, borderRadius: 12, backgroundColor: '#E5F4EF' },
  avisoTareaError: { backgroundColor: '#FDECEA' },
  textoAvisoError: { color: '#B71C1C' },

  // Cámara a pantalla completa en el móvil (UT 1797)
  camaraPantallaCompleta: { flex: 1, backgroundColor: '#000' },
  camaraBarraSuperior: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 'max(16px, env(safe-area-inset-top))' as any,
  },
  camaraPildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  camaraTextoPildora: { fontFamily: fuentes.bold, color: colores.blanco, fontSize: 15 },
  camaraBotonCancelar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  camaraTextoCancelar: { fontFamily: fuentes.bold, color: colores.blanco, fontSize: 20 },
  camaraBarraInferior: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 10,
    paddingBottom: 'max(28px, env(safe-area-inset-bottom))' as any,
    paddingTop: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  camaraDisparador: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  camaraDisparadorInterior: { width: 30, height: 30, borderRadius: 6, backgroundColor: '#e53935' },
  camaraAyuda: { fontFamily: fuentes.regular, color: colores.blanco, fontSize: 13, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 4 },

  // Cámara de escritorio (ventana KAIRÓS)
  pildoraGrabando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colores.fondo,
  },
  puntoRojo: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#E53935' },
  contenedorVideo: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' },
});
