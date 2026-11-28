import React, { useState, useEffect, useRef } from 'react';
import { ReproductorVideoGuia } from '../../components/ReproductorVideoGuia';
import * as ExpoRouter from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Button,
  Alert,
  Platform,
  Modal,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { obtenerTodosLosPacientes, enviarPractica } from '../../services/tareasService';
import {
  PracticaFamilia,
  agruparPorModulo,
  obtenerPracticasDelPaciente,
  practicaConFeedbackMasReciente,
  ordenarPorFechaAsignacion,
  textoEstado,
} from '../../services/panelFamiliaService';
import { FeedbackDePractica } from '../../components/FeedbackDePractica';
import { RepetirPractica } from '../../components/RepetirPractica';
import { EscucharInstrucciones } from '../../components/EscucharInstrucciones';
import { MarcaInsignias, RachaFamilia } from '../../components/RachaFamilia';
import { calcularRacha, insigniasPorPractica } from '../../services/rachaService';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import { useSesionFamiliaOpcional } from '../../sesion/SesionFamilia';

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
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<{
    uri: string;
    name: string;
    tipo?: 'archivo' | 'grabacion';
  } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [grabandoNativo, setGrabandoNativo] = useState(false);

  // Estados para grabación y modal de notificación
  const [modalNotificacionVisible, setModalNotificacionVisible] = useState(false);
  const [grabandoEnWeb, setGrabandoEnWeb] = useState(false);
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

  const cargarTareas = async () => {
    if (!pacienteActual) return;
    try {
      // UT 1141: todas las prácticas del niño (pendientes, enviadas y con feedback)
      const datos = await obtenerPracticasDelPaciente(pacienteActual);
      setTareas(datos || []);
      setTareaSeleccionada(null);
      setArchivoSeleccionado(null);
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
    if (!archivoSeleccionado) {
      mostrarAlerta('Aviso', 'Por favor, selecciona un archivo o graba un vídeo antes de enviar.');
      return;
    }

    setEnviando(true);
    try {
      // IMPORTANTE: Le pasamos la URI real para que el servicio pueda extraer el archivo físico
      await enviarPractica(tareaId, archivoSeleccionado.uri);
      mostrarAlerta('¡Éxito!', `"${archivoSeleccionado.name}" enviado correctamente.`);
      await cargarTareas();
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
  // UT 1449: racha semanal e insignias, calculadas con las mismas prácticas. Se ven en el historial,
  // de forma discreta: el resumen arriba y cada insignia marcada en la práctica donde se consiguió
  const racha = calcularRacha(tareas);
  const insigniasDePractica = insigniasPorPractica(racha);
  const nombreNino = pacientes.find((p) => p.id === pacienteActual)?.nombre_nino;

  // Tarjeta de una práctica (módulo, fecha, estado y, al abrirla, sus acciones). La usan la vista por módulos y el historial.
  const tarjetaDePractica = (tarea: PracticaFamilia) => {
    const esSeleccionada = tareaSeleccionada === tarea.id;
    const esLaMasReciente = masReciente?.id === tarea.id;
    const modulo = tarea.modulos;

    const materialesTexto = Array.isArray(modulo?.ideas_materiales)
      ? modulo.ideas_materiales.join(', ')
      : modulo?.ideas_materiales || 'No especificados';

    return (
      <View key={tarea.id} style={styles.tarjetaTarea} testID="tarjeta-practica">
        <TouchableOpacity
          style={styles.cabeceraTarea}
          onPress={() => {
            setTareaSeleccionada(esSeleccionada ? null : tarea.id);
            setArchivoSeleccionado(null);
          }}
        >
          <Text style={styles.tituloModulo}>{modulo?.titulo || 'Módulo asignado'}</Text>
          <View style={styles.badges}>
            {esLaMasReciente && <Text style={styles.badgeNuevo}>Feedback nuevo</Text>}
            <Text
              style={[
                styles.estadoBadge,
                tarea.estado === 'completada' && styles.estadoEnviada,
                tarea.estado === 'evaluada' && styles.estadoConFeedback,
              ]}
            >
              {textoEstado(tarea.estado)}
            </Text>
          </View>
        </TouchableOpacity>
        {tarea.fecha_asignacion && (
          <Text style={styles.fechaPractica}>
            Asignada el {new Date(tarea.fecha_asignacion).toLocaleDateString('es-ES')}
          </Text>
        )}

        {/* Pendiente: se puede practicar y enviar el vídeo */}
        {esSeleccionada && tarea.estado === 'pendientes' && (
          <View style={styles.detalleTarea}>
            {/* UT 1406: las instrucciones de la terapeuta, con botón para escucharlas */}
            {tarea.instrucciones?.trim() ? (
              <EscucharInstrucciones texto={tarea.instrucciones} audioRuta={tarea.instrucciones_audio} />
            ) : null}

            <Text style={styles.label}>Objetivo:</Text>
            <Text style={styles.texto}>{modulo?.objetivo || 'Sin objetivo'}</Text>

            <Text style={styles.label}>Ideas de materiales:</Text>
            <Text style={styles.texto}>{materialesTexto}</Text>

            <Text style={styles.label}>Vídeo Guía:</Text>
            <ReproductorVideoGuia url={modulo?.video_guia_url} />

            {/* SECCIÓN DE SELECCIÓN DE ARCHIVO Y GRABACIÓN */}
            <View style={styles.seccionArchivo}>
              <Text style={styles.label}>Adjuntar vídeo o archivo de práctica:</Text>

              <View style={styles.filaBotones}>
                <TouchableOpacity
                  style={styles.botonAdjuntar}
                  onPress={seleccionarArchivo}
                  disabled={estaGrabando || enviando}
                >
                  <Text style={styles.textoBotonAdjuntar}>
                    📁 {archivoSeleccionado && archivoSeleccionado.tipo === 'archivo'
                      ? 'Cambiar archivo'
                      : 'Seleccionar archivo/vídeo'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.botonGrabar}
                  onPress={solicitarGrabarVideo}
                  disabled={estaGrabando || enviando}
                >
                  <Text style={styles.textoBotonGrabar}>
                    {estaGrabando
                      ? '🎥 Grabando...'
                      : archivoSeleccionado && archivoSeleccionado.tipo === 'grabacion'
                      ? '🎥 Grabar de nuevo'
                      : '🎥 Grabar'}
                  </Text>
                </TouchableOpacity>
              </View>

              {archivoSeleccionado && (
                <View style={styles.contenedorArchivoSeleccionado}>
                  <Text style={styles.textoArchivoSeleccionado}>
                    {archivoSeleccionado.tipo === 'grabacion'
                      ? '🎥 Vídeo grabado: '
                      : '📁 Adjuntado: '}
                    <Text style={{ fontWeight: 'bold' }}>{archivoSeleccionado.name}</Text>
                  </Text>
                  <TouchableOpacity onPress={() => setArchivoSeleccionado(null)}>
                    <Text style={styles.botonEliminarArchivo}>Quitar</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.botonContainer}>
              <Button
                title={enviando ? 'Enviando...' : '📤 Enviar Práctica'}
                color="#28a745"
                onPress={() => manejarEnvioVideo(tarea.id)}
                disabled={enviando || estaGrabando || !archivoSeleccionado}
              />
            </View>
          </View>
        )}

        {/* Enviada: falta que la terapeuta la revise */}
        {esSeleccionada && tarea.estado === 'completada' && (
          <View style={styles.detalleTarea}>
            <Text style={styles.texto}>
              Práctica enviada
              {tarea.fecha_envio ? ` el ${new Date(tarea.fecha_envio).toLocaleDateString('es-ES')}` : ''}. Tu
              terapeuta la revisará y te dará feedback.
            </Text>
          </View>
        )}

        {/* Con feedback: el feedback de la terapeuta, dentro de su práctica. Solo cuando ya lo ha enviado:
            mientras la práctica está «Enviada», la fila de feedback es un borrador y la familia no debe oírlo */}
        {esSeleccionada && tarea.estado === 'evaluada' && tarea.feedback && (
          <View style={styles.detalleTarea}>
            <FeedbackDePractica feedback={tarea.feedback} />
          </View>
        )}

        {/* UT 1401: una práctica enviada (Enviada o Con feedback) se puede repetir: se abre la nueva para grabar */}
        {esSeleccionada && (tarea.estado === 'completada' || tarea.estado === 'evaluada') && (
          <View style={styles.detalleTarea}>
            <RepetirPractica
              practicaId={tarea.id}
              onRepetida={async (idNueva) => {
                await cargarTareas();
                setTareaSeleccionada(idNueva);
              }}
            />
          </View>
        )}
      </View>
    );
  };

  if (cargando) {
    return (
      <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0000ff" />
        </View>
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
            <Picker
              selectedValue={pacienteActual}
              onValueChange={(itemValue) => itemValue && setPacienteActual(itemValue)}
            >
              {pacientes.map((p) => (
                <Picker.Item key={p.id} label={`${p.nombre_nino} (${p.nombre_familia})`} value={p.id} />
              ))}
            </Picker>
          </View>
        </View>

        {/* FEEDBACK MÁS RECIENTE: lo primero que ve la familia al entrar */}
        {masReciente?.feedback && (
          <View style={styles.tarjetaUltimoFeedback}>
            <View style={styles.cabeceraTarea}>
              <Text style={styles.tituloSeccion}>Feedback más reciente</Text>
              <Text style={styles.badgeNuevo}>Nuevo</Text>
            </View>
            <Text style={styles.tituloModulo}>{masReciente.modulos?.titulo || 'Módulo asignado'}</Text>
            <FeedbackDePractica feedback={masReciente.feedback} />
          </View>
        )}

        <View style={styles.separador} />
        <Text style={styles.titulo}>{nombreNino ? `Prácticas de ${nombreNino}` : 'Prácticas'}</Text>
        <View style={styles.filaBotonesAcciones}>
          <View style={styles.botonHistorial}>
            <Button title={verHistorial ? 'Ver por módulos' : 'Historial'} onPress={() => setVerHistorial((v) => !v)} />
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
          grupos.map((grupo) => (
            <View key={grupo.moduloId} style={styles.grupoModulo}>
              <Text style={styles.tituloGrupo}>
                {`Módulo: ${grupo.titulo} (${grupo.practicas.length} ${grupo.practicas.length === 1 ? 'práctica' : 'prácticas'})`}
              </Text>
              {grupo.practicas.map(tarjetaDePractica)}
            </View>
          ))
        )}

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
                <TouchableOpacity
                  style={styles.botonModalAceptar}
                  onPress={confirmarYGrabarDesdeModal}
                >
                  <Text style={styles.textoModalAceptar}>Activar y Grabar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* VISTA DE GRABACIÓN EN VIVO (WEB) */}
        <Modal
          visible={grabandoEnWeb}
          transparent={true}
          animationType="slide"
          onRequestClose={() => detenerGrabacionWeb(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCamaraCard}>
              <View style={styles.cabeceraCamara}>
                <View style={styles.indicadorGrabando}>
                  <View style={styles.puntoRojo} />
                  <Text style={styles.textoGrabando}>
                    Grabando: {formatearSegundos(tiempoGrabacion)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => detenerGrabacionWeb(false)}>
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
                    },
                  })}
              </View>

              <View style={styles.accionesCamara}>
                <TouchableOpacity
                  style={styles.botonDetenerGrabacion}
                  onPress={() => detenerGrabacionWeb(true)}
                >
                  <Text style={styles.textoBotonDetener}>⏹️ Detener y adjuntar vídeo</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  cabeceraTarea: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tituloModulo: { fontSize: 16, fontWeight: 'bold', color: '#333' },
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
  tituloGrupo: { fontSize: 15, fontWeight: 'bold', color: '#0050b3', marginBottom: 8 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  estadoEnviada: { color: '#004085', backgroundColor: '#cce5ff' },
  estadoConFeedback: { color: '#135200', backgroundColor: '#d9f7be' },
  estadoBadge: {
    color: '#856404',
    fontWeight: 'bold',
    fontSize: 12,
    backgroundColor: '#fff3cd',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  detalleTarea: { marginTop: 15, paddingTop: 15, borderTopWidth: 1, borderColor: '#eee' },
  label: { fontWeight: 'bold', marginTop: 10, color: '#555' },
  texto: { color: '#333', marginBottom: 5 },
  enlace: { color: '#007bff', textDecorationLine: 'underline', marginBottom: 15 },
  seccionArchivo: {
    marginVertical: 10,
    padding: 12,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  filaBotones: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  botonAdjuntar: {
    flex: 1,
    backgroundColor: '#e9ecef',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  textoBotonAdjuntar: {
    color: '#495057',
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'center',
  },
  botonGrabar: {
    flex: 1,
    backgroundColor: '#e3f2fd',
    borderColor: '#90caf9',
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  textoBotonGrabar: {
    color: '#0d47a1',
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'center',
  },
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
  botonContainer: { marginTop: 15 },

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
