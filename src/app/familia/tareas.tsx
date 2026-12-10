import React, { useState, useEffect, useRef } from 'react';
import { ReproductorVideoGuia } from '../../components/ReproductorVideoGuia';
import * as ExpoRouter from 'expo-router';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, Alert, Platform, Modal } from 'react-native';
import { BotonTactil } from '../../components/BotonTactil';
import { Picker } from '@react-native-picker/picker';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { obtenerTodosLosPacientes, enviarPractica } from '../../services/tareasService';
import {
  PracticaFamilia,
  agruparPorModulo,
  esFeedbackNuevo,
  esTareaNueva,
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
import { BotonPrincipal, BotonSecundario, CampoTexto } from '../../components/kairos/Comunes';
import { colores, textos } from '../../tema/kairos';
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
  const setPacienteActual = sesion ? sesion.elegirPaciente : setPacienteLocal;
  const cargando = sesion ? sesion.cargando : cargandoLocal;

  // UT 1138: el historial muestra todas las prácticas del paciente en una sola lista cronológica
  const [verHistorial, setVerHistorial] = useState(false);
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
      }
    } catch (error) {
      mostrarAlerta('Error', 'No se pudo seleccionar el archivo.');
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
      mostrarAlerta(
        'Permiso de cámara',
        'No se pudo activar la cámara web. Asegúrate de permitir el acceso en el navegador.'
      );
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

          mostrarAlerta(
            'Vídeo grabado',
            `El vídeo "${nombreVideo}" ha quedado adjuntado. Ahora puedes subirlo pulsando "Enviar Práctica".`
          );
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
          mostrarAlerta(
            'Permiso requerido',
            'Es necesario autorizar el acceso a la cámara para grabar el vídeo.'
          );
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

        mostrarAlerta(
          'Vídeo grabado',
          `El vídeo "${nombreVideo}" ha quedado adjuntado. Puedes revisarlo o subirlo pulsando "Enviar Práctica".`
        );
      }
    } catch (error) {
      mostrarAlerta('Error', 'No se pudo activar la cámara o grabar el vídeo.');
    } finally {
      setGrabandoNativo(false);
    }
  };

  const manejarEnvioVideo = async (tareaId: string) => {
    const tareaActual = tareas.find((t) => t.id === tareaId);
    if (tareaActual && estaTareaVencida(tareaActual)) {
      mostrarAlerta('Plazo vencido', 'El plazo para realizar esta tarea ya ha pasado y no se puede enviar.');
      return;
    }

    if (!archivoSeleccionado) {
      mostrarAlerta('Aviso', 'Por favor, selecciona un archivo o graba un vídeo antes de enviar.');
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
      mostrarAlerta('¡Éxito!', `"${archivoSeleccionado.name}" enviado correctamente.`);
      await cargarTareas({ conservarAbierta: true });
    } catch (error: any) {
      mostrarAlerta('Error', error.message);
    } finally {
      setEnviando(false);
    }
  };

  const estaGrabando = grabandoNativo || grabandoEnWeb;

  // UT 1141: prácticas agrupadas por módulo y, arriba del todo, el feedback más reciente
  const grupos = agruparPorModulo(tareas);
  const masReciente = practicaConFeedbackMasReciente(tareas);
  const tareasUltimoDia = tareas.filter((t) => esUltimoDiaDePlazo(t));
  // UT 1449: racha semanal e insignias, calculadas con las mismas prácticas. Se ven en el historial,
  // de forma discreta: el resumen arriba y cada insignia marcada en la práctica donde se consiguió
  const racha = calcularRacha(tareas);
  const insigniasDePractica = insigniasPorPractica(racha);
  const nombreNino = pacientes.find((p) => p.id === pacienteActual)?.nombre_nino;

  const abrirPractica = (id: string) => {
    setTareaSeleccionada(id);
    setArchivoSeleccionado(null);
    setComentarioFamilia('');
  };

  const volverALaLista = () => {
    setTareaSeleccionada(null);
    setArchivoSeleccionado(null);
    setComentarioFamilia('');
  };

  // Tarjeta de una práctica en la lista (módulo, fecha y estado). Al pulsarla se abre la práctica entera.
  // La usan la vista por módulos y el historial.
  const tarjetaDePractica = (tarea: PracticaFamilia) => {
    const tareaNueva = esTareaNueva(tarea);
    const feedbackNuevo = esFeedbackNuevo(tarea);
    const vencida = estaTareaVencida(tarea);
    const ultimoDia = esUltimoDiaDePlazo(tarea);
    const fechaLimiteTexto = formatearFechaLimite(tarea.fecha_limite);
    const modulo = tarea.modulos;

    return (
      <View
        key={tarea.id}
        style={[
          styles.tarjetaTarea,
          (tareaNueva || feedbackNuevo || ultimoDia) && styles.tarjetaConNovedad,
          vencida && styles.tarjetaVencida,
        ]}
        testID="tarjeta-practica"
      >
        <TouchableOpacity
          style={styles.cabeceraTarea}
          accessibilityRole="button"
          onPress={() => abrirPractica(tarea.id)}
        >
          <Text style={styles.tituloModulo}>{modulo?.titulo || 'Módulo asignado'}</Text>
          <View style={styles.badges}>
            {ultimoDia && (
              <Text testID="badge-ultimo-dia" style={styles.badgeUltimoDia}>
                Último día
              </Text>
            )}
            {tareaNueva && (
              <Text testID="novedad-tarea-nueva" style={[styles.badgeNuevo, styles.badgeTareaNueva]}>
                Tarea nueva
              </Text>
            )}
            {feedbackNuevo && <Text style={styles.badgeNuevo}>Feedback nuevo</Text>}
            <Text
              style={[
                styles.estadoBadge,
                vencida && styles.estadoVencida,
                tarea.estado === 'completada' && styles.estadoEnviada,
                tarea.estado === 'evaluada' && styles.estadoConFeedback,
              ]}
            >
              {vencida ? 'Plazo vencido' : textoEstado(tarea.estado)}
            </Text>
          </View>
        </TouchableOpacity>
        {tarea.fecha_asignacion && (
          <Text style={styles.fechaPractica}>
            Asignada el {new Date(tarea.fecha_asignacion).toLocaleDateString('es-ES')}
          </Text>
        )}
        {fechaLimiteTexto ? (
          <Text
            style={
              vencida
                ? styles.fechaVencida
                : ultimoDia
                ? styles.fechaUltimoDia
                : styles.fechaPractica
            }
          >
            {vencida
              ? `Plazo vencido el ${fechaLimiteTexto} (no se puede realizar)`
              : ultimoDia
              ? `⏰ Último día para realizarla: ${fechaLimiteTexto}`
              : `Fecha límite: ${fechaLimiteTexto}`}
          </Text>
        ) : null}
      </View>
    );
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
        onVolver={volverALaLista}
        material={
          <>
            <View style={styles.bloque}>
              <Text style={styles.label}>Vídeo guía:</Text>
              <ReproductorVideoGuia url={modulo?.video_guia_url} />
            </View>
            <View style={styles.bloque}>
              <Text style={styles.label}>Objetivo:</Text>
              <Text style={textos.cuerpo}>{modulo?.objetivo || 'Sin objetivo'}</Text>
            </View>
            <View style={styles.bloque}>
              <Text style={styles.label}>Ideas de materiales:</Text>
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
                  <Text style={styles.avisoUltimoDiaTexto}>
                    {`⏰ Hoy es el último día para realizar esta tarea (${fechaLimiteTexto}).`}
                  </Text>
                </View>
              ) : null}
              <Text style={textos.tituloSeccion}>Comparte cómo ha ido</Text>
              <Text style={textos.cuerpo}>Graba o adjunta un vídeo de la práctica para tu terapeuta.</Text>

              <View style={styles.filaBotones}>
                <View style={styles.celdaBoton}>
                  <BotonSecundario
                    color={colores.verde}
                    texto={`📁 ${
                      archivoSeleccionado && archivoSeleccionado.tipo === 'archivo'
                        ? 'Cambiar archivo'
                        : 'Seleccionar archivo/vídeo'
                    }`}
                    onPress={seleccionarArchivo}
                    desactivado={estaGrabando || enviando}
                  />
                </View>
                <View style={styles.celdaBoton}>
                  <BotonSecundario
                    color={colores.verde}
                    texto={
                      estaGrabando
                        ? '🎥 Grabando...'
                        : archivoSeleccionado && archivoSeleccionado.tipo === 'grabacion'
                        ? '🎥 Grabar de nuevo'
                        : '🎥 Grabar'
                    }
                    onPress={solicitarGrabarVideo}
                    desactivado={estaGrabando || enviando}
                  />
                </View>
              </View>

              {archivoSeleccionado ? (
                <View style={styles.contenedorArchivoSeleccionado}>
                  <Text style={styles.textoArchivoSeleccionado}>
                    {archivoSeleccionado.tipo === 'grabacion' ? '🎥 Vídeo grabado: ' : '📁 Adjuntado: '}
                    <Text style={{ fontWeight: 'bold' }}>{archivoSeleccionado.name}</Text>
                  </Text>
                  <TouchableOpacity accessibilityRole="button" onPress={() => setArchivoSeleccionado(null)}>
                    <Text style={styles.botonEliminarArchivo}>Quitar</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Text style={textos.micro}>Sin vídeo adjunto todavía</Text>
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
      {/* NOTIFICACIÓN / MODAL DE ACTIVACIÓN DE CÁMARA */}
      <Modal
        visible={modalNotificacionVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setModalNotificacionVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalIcono}>📷</Text>
            <Text style={styles.modalTitulo}>Activar Cámara</Text>
            <Text style={styles.modalMensaje}>
              Se va a activar la cámara para comenzar a grabar el vídeo de la tarea.
            </Text>
            <View style={styles.modalBotones}>
              <TouchableOpacity
                style={styles.botonModalCancelar}
                onPress={() => setModalNotificacionVisible(false)}
              >
                <Text style={styles.textoModalCancelar}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.botonModalAceptar} onPress={confirmarYGrabarDesdeModal}>
                <Text style={styles.textoModalAceptar}>Activar y Grabar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* VISTA DE GRABACIÓN EN VIVO (WEB) */}
      <Modal
        visible={grabandoEnWeb}
        transparent={!esMovil}
        animationType={esMovil ? 'fade' : 'slide'}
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
        ) : (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCamaraCard}>
            <View style={styles.cabeceraCamara}>
              <View style={styles.indicadorGrabando}>
                <View style={styles.puntoRojo} />
                <Text style={styles.textoGrabando}>Grabando: {formatearSegundos(tiempoGrabacion)}</Text>
              </View>
              <TouchableOpacity style={styles.botonCerrarCamara} onPress={() => detenerGrabacionWeb(false)}>
                <Text style={styles.textoCerrarCamara}>✕ Cancelar</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.contenedorVideo}>
              {Platform.OS === 'web' &&
                React.createElement('video', {
                  ref: videoWebRef,
                  autoPlay: true,
                  playsInline: true,
                  muted: true,
                  style: {
                    width: '100%',
                    height: 280,
                    backgroundColor: '#000',
                    borderRadius: 8,
                    objectFit: 'cover',
                    transform: camaraFrontal ? 'scaleX(-1)' : 'none',
                  },
                })}
            </View>

            <View style={styles.accionesCamara}>
              <TouchableOpacity style={styles.botonDetenerGrabacion} onPress={() => detenerGrabacionWeb(true)}>
                <Text style={styles.textoBotonDetener}>⏹️ Detener y adjuntar vídeo</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        )}
      </Modal>
    </>
  );

  if (cargando) {
    return (
      <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0000ff" />
        </View>
      </PantallaFamilia>
    );
  }

  // UT 1764: con una práctica abierta se ve ella sola, con «← Mis tareas» para volver a la lista
  const practicaAbierta = tareaSeleccionada ? tareas.find((t) => t.id === tareaSeleccionada) : undefined;
  if (practicaAbierta) {
    return (
      <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual}>
        {vistaDePractica(practicaAbierta)}
        {ventanasDeGrabacion}
      </PantallaFamilia>
    );
  }

  return (
    <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual}>
      <View style={styles.container}>
        <Text style={styles.titulo}>Panel principal de la familia</Text>

        {/* LOGIN SIMULADO */}
        <View style={styles.loginContainer}>
          <Text style={styles.tituloSecundario}>¿Qué familia eres? (Simulación Login)</Text>
          <View style={styles.pickerContainer}>
            <Picker style={{ height: 44 }}
              selectedValue={pacienteActual}
              onValueChange={(itemValue) => itemValue && setPacienteActual(itemValue)}
            >
              {pacientes.map((p) => (
                <Picker.Item key={p.id} label={`${p.nombre_nino} (${p.nombre_familia})`} value={p.id} />
              ))}
            </Picker>
          </View>
        </View>

        {/* RECORDATORIO DE ÚLTIMO DÍA DE PLAZO */}
        {tareasUltimoDia.length > 0 && (
          <View style={styles.avisoUltimoDiaBanner} testID="aviso-ultimo-dia-tareas">
            <Text style={styles.avisoUltimoDiaTexto}>
              {tareasUltimoDia.length === 1
                ? `⏰ Recordatorio: hoy es el último día para realizar «${tareasUltimoDia[0].modulos?.titulo || 'tu práctica'}».`
                : `⏰ Recordatorio: hoy es el último día para realizar ${tareasUltimoDia.length} tareas pendientes.`}
            </Text>
          </View>
        )}

        {/* FEEDBACK MÁS RECIENTE: lo primero que ve la familia al entrar */}
        {masReciente?.feedback && (
          <View style={styles.tarjetaUltimoFeedback}>
            <View style={styles.cabeceraTarea}>
              <Text style={styles.tituloSeccion}>Feedback más reciente</Text>
              {esFeedbackNuevo(masReciente) && <Text style={styles.badgeNuevo}>Nuevo</Text>}
            </View>
            <Text style={styles.tituloModulo}>{masReciente.modulos?.titulo || 'Módulo asignado'}</Text>
            <FeedbackDePractica feedback={masReciente.feedback} />
          </View>
        )}

        <View style={styles.separador} />
        <Text style={styles.titulo}>{nombreNino ? `Prácticas de ${nombreNino}` : 'Prácticas'}</Text>
        <View style={styles.filaBotonesAcciones}>
          <View style={styles.botonHistorial}>
            <BotonTactil title={verHistorial ? 'Ver por módulos' : 'Historial'} onPress={() => setVerHistorial((v) => !v)} />
          </View>
          <TouchableOpacity
            testID="boton-buscar-feedbacks"
            accessibilityRole="button"
            style={styles.botonBuscarFeedbacks}
            onPress={() =>
              router.push({
                pathname: '/familia/buscar',
                params: { pacienteId: pacienteActual ?? '' },
              })
            }
          >
            <Text style={styles.textoBotonBuscarFeedbacks}>🔍 Buscar feedbacks</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="boton-calendario-hitos"
            accessibilityRole="button"
            style={styles.botonBuscarFeedbacks}
            onPress={() =>
              router.push({
                pathname: '/familia/calendario',
                params: { pacienteId: pacienteActual ?? '' },
              })
            }
          >
            <Text style={styles.textoBotonBuscarFeedbacks}>📅 Calendario de hitos</Text>
          </TouchableOpacity>
          {/* UT 1095: mensajes con la terapeuta */}
          <TouchableOpacity
            testID="boton-mensajes"
            accessibilityRole="button"
            style={styles.botonBuscarFeedbacks}
            onPress={() =>
              router.push({
                pathname: '/familia/mensajes',
                params: { pacienteId: pacienteActual ?? '' },
              })
            }
          >
            <Text style={styles.textoBotonBuscarFeedbacks}>💬 Mensajes</Text>
          </TouchableOpacity>
        </View>

        {verHistorial ? (
          <View>
            {/* UT 1449: «Vuestro camino» (racha e insignias), solo en el historial */}
            <RachaFamilia resumen={racha} />
            <View style={styles.separador} />
            {tareas.length === 0 ? (
              <Text style={styles.textoVacio}>Todavía no hay prácticas para este paciente.</Text>
            ) : (
              ordenarPorFechaAsignacion(tareas).map((tarea) => (
                <View key={tarea.id}>
                  {insigniasDePractica[tarea.id] && <MarcaInsignias insignias={insigniasDePractica[tarea.id]} />}
                  {tarjetaDePractica(tarea)}
                </View>
              ))
            )}
          </View>
        ) : tareas.length === 0 ? (
          <Text style={styles.textoVacio}>Todavía no hay prácticas asignadas para este paciente.</Text>
        ) : (
          grupos.map((grupo) => {
            const nuevas = grupo.practicas.filter(tieneNovedad).length;
            return (
              <View key={grupo.moduloId} style={styles.grupoModulo}>
                <View style={styles.filaTituloGrupo}>
                  <Text style={styles.tituloGrupo}>
                    {`Módulo: ${grupo.titulo} (${grupo.practicas.length} ${grupo.practicas.length === 1 ? 'práctica' : 'prácticas'})`}
                  </Text>
                  {nuevas > 1 && (
                    <Text testID="novedades-modulo" style={styles.contadorModulo}>
                      {`${nuevas} nuevas`}
                    </Text>
                  )}
                </View>
                {grupo.practicas.map(tarjetaDePractica)}
              </View>
            );
          })
        )}

        {ventanasDeGrabacion}
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  campoComentario: { minHeight: 96, textAlignVertical: 'top' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 200 },
  loginContainer: {
    padding: 15,
    backgroundColor: '#e6f7ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#91d5ff',
  },
  tituloSecundario: { fontSize: 14, fontWeight: 'bold', marginBottom: 10, color: '#0050b3' },
  pickerContainer: { borderWidth: 1, borderColor: '#ccc', borderRadius: 5, backgroundColor: '#fff' },
  separador: { height: 20 },
  titulo: { fontSize: 20, fontWeight: 'bold', marginBottom: 15 },
  filaBotonesAcciones: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  botonHistorial: { marginBottom: 0 },
  botonBuscarFeedbacks: {
    backgroundColor: '#1F5C8C',
    minHeight: 44,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotonBuscarFeedbacks: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  textoVacio: { fontStyle: 'italic', color: '#666', textAlign: 'center', marginTop: 20 },
  tarjetaTarea: {
    backgroundColor: '#fff',
    borderRadius: 8,
    marginBottom: 15,
    padding: 15,
    elevation: 2,
  },
  // Si el título y las etiquetas no caben en una línea, las etiquetas pasan debajo y siguen dentro de la tarjeta
  cabeceraTarea: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 44 },
  tituloModulo: { fontSize: 16, fontWeight: 'bold', color: '#333', flexShrink: 1 },
  tituloSeccion: { fontSize: 16, fontWeight: 'bold', color: '#135200' },
  tarjetaUltimoFeedback: {
    marginTop: 20,
    backgroundColor: '#f6ffed',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#b7eb8f',
    padding: 15,
    gap: 6,
  },
  grupoModulo: { marginBottom: 10 },
  filaTituloGrupo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  tituloGrupo: { fontSize: 15, fontWeight: 'bold', color: '#0050b3' },
  // UT 1139: lo nuevo se señala con el naranja de la marca, igual que los puntos de la barra de navegación
  contadorModulo: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
    backgroundColor: colores.naranja,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  tarjetaConNovedad: { borderColor: colores.naranja, borderWidth: 2 },
  tarjetaVencida: { borderColor: '#E57373', borderWidth: 1.5, backgroundColor: '#FFF9F9' },
  badgeTareaNueva: { backgroundColor: colores.naranja },
  badgeUltimoDia: {
    color: '#9A3412',
    fontWeight: 'bold',
    fontSize: 12,
    backgroundColor: '#FFE0B2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  badgeNuevo: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
    backgroundColor: '#389e0d',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  fechaPractica: { color: '#888', fontSize: 12, marginTop: 4 },
  fechaUltimoDia: { color: '#C2410C', fontSize: 12, fontWeight: 'bold', marginTop: 4 },
  fechaVencida: { color: '#B71C1C', fontSize: 12, fontWeight: 'bold', marginTop: 4 },
  estadoEnviada: { color: '#004085', backgroundColor: '#cce5ff' },
  estadoConFeedback: { color: '#135200', backgroundColor: '#d9f7be' },
  estadoVencida: { color: '#B71C1C', backgroundColor: '#FDECEA' },
  avisoUltimoDiaBanner: {
    marginTop: 16,
    backgroundColor: '#FFF4E5',
    borderWidth: 1.5,
    borderColor: colores.naranja,
    borderRadius: 10,
    padding: 12,
  },
  avisoUltimoDiaCaja: {
    backgroundColor: '#FFF4E5',
    borderWidth: 1,
    borderColor: colores.naranja,
    borderRadius: 10,
    padding: 12,
  },
  avisoUltimoDiaTexto: {
    color: '#9A3412',
    fontWeight: 'bold',
    fontSize: 13,
  },
  cajaPlazoVencido: {
    backgroundColor: '#FDECEA',
    borderWidth: 1,
    borderColor: '#E57373',
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  tituloPlazoVencido: {
    ...textos.tituloSeccion,
    color: '#B71C1C',
  },
  estadoBadge: {
    color: '#856404',
    fontWeight: 'bold',
    fontSize: 12,
    backgroundColor: '#fff3cd',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  bloque: { gap: 6 },
  label: { ...textos.cuerpoSemibold },
  texto: { color: '#333', marginBottom: 5 },
  filaBotones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  celdaBoton: { flexGrow: 1, flexBasis: 180 },
  contenedorArchivoSeleccionado: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    padding: 10,
    backgroundColor: '#edf7ed',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#c8e6c9',
  },
  textoArchivoSeleccionado: {
    color: '#2e7d32',
    fontSize: 13,
    flex: 1,
  },
  botonEliminarArchivo: {
    color: '#d32f2f',
    fontSize: 12,
    fontWeight: 'bold',
    marginLeft: 8,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },

  // Estilos de los modales
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 24,
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  modalIcono: {
    fontSize: 44,
    marginBottom: 12,
  },
  modalTitulo: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalMensaje: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  modalBotones: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  botonModalCancelar: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#f1f3f5',
    alignItems: 'center',
  },
  textoModalCancelar: {
    color: '#495057',
    fontWeight: 'bold',
    fontSize: 14,
  },
  botonModalAceptar: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#007bff',
    alignItems: 'center',
  },
  textoModalAceptar: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },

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
  camaraTextoPildora: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  camaraBotonCancelar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  camaraTextoCancelar: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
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
  camaraAyuda: { color: '#fff', fontSize: 13, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 4 },

  // Estilos de la vista de grabación de vídeo
  modalCamaraCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    width: '100%',
    maxWidth: 500,
    elevation: 8,
  },
  cabeceraCamara: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  indicadorGrabando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  puntoRojo: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#e53935',
  },
  textoGrabando: {
    fontWeight: 'bold',
    color: '#c62828',
    fontSize: 14,
  },
  botonCerrarCamara: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  textoCerrarCamara: {
    color: '#666',
    fontWeight: 'bold',
    padding: 6,
  },
  contenedorVideo: {
    backgroundColor: '#000',
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 14,
  },
  accionesCamara: {
    alignItems: 'center',
  },
  botonDetenerGrabacion: {
    backgroundColor: '#d32f2f',
    minHeight: 52,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    width: '100%',
  },
  textoBotonDetener: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
});
