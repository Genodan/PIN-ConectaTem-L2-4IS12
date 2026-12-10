import { supabase } from '../utils/supabase';
import { estaTareaVencida } from './plazoTareaService';

// Bucket privado de los vídeos que graba la familia: solo se ven con una URL firmada que caduca.
const BUCKET_VIDEOS = 'videos-practicas';
const SEGUNDOS_VALIDEZ_VIDEO = 3600;

// 1. Obtener todos los pacientes para el desplegable de la familia
export const obtenerTodosLosPacientes = async () => {
  const { data, error } = await supabase
    .from('pacientes')
    .select('id, nombre_nino, nombre_familia');

  if (error) {
    console.error('Error cargando pacientes:', error);
    throw new Error('Error al cargar pacientes: ' + error.message);
  }
  return data;
};

// 2. Obtener las tareas en estado 'pendientes'
export const obtenerTareasPendientes = async (pacienteId: string) => {
  const { data, error } = await supabase
    .from('tareas')
    .select(`
      id,
      estado,
      fecha_limite,
      modulo_id,
      modulos (
        id,
        titulo,
        objetivo,
        video_guia_url,
        ideas_materiales
      )
    `)
    .eq('paciente_id', pacienteId)
    .eq('estado', 'pendientes');

  if (error) {
    console.error('Error cargando tareas pendientes:', error);
    throw new Error('Error al cargar tareas pendientes: ' + error.message);
  }
  return data;
};

// 3. Subir el archivo a Storage y luego actualizar la tarea a 'completada'.
// «comentario» (opcional): lo que la familia le cuenta a la terapeuta («La familia nos cuenta»).
// «fechaLimite» (opcional): si se indica y ya ha pasado el día límite, bloquea el envío.
export const enviarPractica = async (
  tareaId: string,
  archivoUri: string,
  comentario?: string,
  fechaLimite?: string | null,
) => {
  try {
    if (fechaLimite && estaTareaVencida({ estado: 'pendientes', fecha_limite: fechaLimite })) {
      throw new Error('El plazo para realizar esta tarea ha vencido y ya no se puede enviar.');
    }

    // 1. Transformar el archivo local (o de la web) en un formato Blob
    const response = await fetch(archivoUri);
    const blob = await response.blob();

    // 2. Extraer la extensión de forma segura desde el "tipo" real del archivo (MIME type)
    const mimeType = blob.type || 'video/mp4';
    
    // Si es "video/webm;codecs=vp9", nos quedamos solo con la palabra "webm"
    let extension = mimeType.split('/')[1]?.split(';')[0] || 'mp4';
    
    // Limpiamos cualquier carácter raro de la extensión por seguridad
    extension = extension.replace(/[^a-zA-Z0-9]/g, '');

    // 3. Crear un nombre de archivo completamente limpio
    const nombreArchivo = `tarea_${tareaId}_${Date.now()}.${extension}`;

    // 4. Subir el archivo al bucket privado de vídeos
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(BUCKET_VIDEOS)
      .upload(nombreArchivo, blob, {
        contentType: mimeType, // Le decimos a Supabase el tipo exacto de vídeo
      });

    if (uploadError) throw new Error('Fallo al subir el vídeo: ' + uploadError.message);

    // 5. Guardar la RUTA del vídeo (no una URL) en la tabla tareas; la URL firmada se pide al verlo
    // El comentario solo se incluye si la familia ha escrito algo
    const textoFamilia = comentario?.trim();
    const { data, error } = await supabase
      .from('tareas')
      .update({ 
        estado: 'completada', 
        video_url: nombreArchivo,
        fecha_envio: new Date().toISOString(),
        ...(textoFamilia ? { comentario_familia: textoFamilia } : {}),
      })
      .eq('id', tareaId)
      .select();

    if (error) throw new Error('Error al actualizar la tarea: ' + error.message);
    if (!data || data.length === 0) throw new Error('No se pudo actualizar la tarea en Supabase.');

    return data[0];
  } catch (error: any) {
    console.error("Error en enviarPractica:", error);
    throw error;
  }
};

// Convierte lo guardado en tareas.video_url en una URL para abrir el vídeo.
// Ahora se guarda la ruta del fichero y se firma al momento (caduca en 1 hora). Las prácticas enviadas
// antes del cambio guardan una URL pública completa: se devuelve tal cual hasta que se migren.
export const obtenerUrlVideo = async (videoUrl: string): Promise<string> => {
  if (/^https?:\/\//.test(videoUrl)) return videoUrl;
  const ruta = videoUrl.replace(new RegExp(`^${BUCKET_VIDEOS}/`), '');
  const { data, error } = await supabase.storage.from(BUCKET_VIDEOS).createSignedUrl(ruta, SEGUNDOS_VALIDEZ_VIDEO);
  if (error || !data) {
    throw new Error('No se pudo cargar el vídeo: ' + (error?.message ?? 'sin respuesta'));
  }
  return data.signedUrl;
};

// 4. Obtener las tareas completadas (Bandeja de entrada del terapeuta)
export const obtenerTareasCompletadas = async (terapeutaId: string) => {
  const { data, error } = await supabase
    .from('tareas')
    .select(`
      id,
      estado,
      video_url,
      fecha_envio,
      visto_por_terapeuta_en,
      pacientes (
        nombre_nino,
        nombre_familia
      ),
      modulos (
        titulo
      )
    `)
    .eq('terapeuta_id', terapeutaId)
    .eq('estado', 'completada');

  if (error) {
    console.error('Error cargando bandeja del terapeuta:', error);
    throw new Error('Error al cargar la bandeja: ' + error.message);
  }
  return data;
};