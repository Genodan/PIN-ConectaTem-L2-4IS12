import { supabase } from '../utils/supabase';
import { ResumenEstructurado } from './feedbackService';

// Nueva interfaz (KAIRÓS) · «Corregir prácticas» (pestaña «Evidencias» de la terapeuta).
// Bandeja con las prácticas que las familias han enviado: «Por revisar» (completada) y «Revisadas» (evaluada).

export type EstadoEvidencia = 'por-revisar' | 'revisada';

export interface FeedbackDeEvidencia {
  id: string;
  audioUrl: string | null;
  transcripcion: string | null;
  resumen: ResumenEstructurado | null;
  resumenAprobado: boolean | null;
  resumenEscrito: string | null;
  enviadoEn: string | null;
}

export interface Evidencia {
  id: string;
  estado: EstadoEvidencia;
  pacienteId: string;
  nino: string;
  identificador: string;
  modulo: string;
  titulo: string; // el que puso la terapeuta al encargarla o, si no puso ninguno, el nombre del módulo
  numero: number; // «Tarea #N»: orden de la práctica entre las del niño, de la más antigua a la más nueva
  instrucciones: string | null;
  comentarioFamilia: string | null;
  videoUrl: string | null;
  fechaEnvio: string | null;
  nueva: boolean; // la terapeuta todavía no la ha abierto (UT 1139)
  // En «Por revisar» puede ser un borrador: nota de voz ya grabada y procesada, pero sin enviar
  feedback: FeedbackDeEvidencia | null;
}

type Relacion<T> = T | T[] | null;
const unoSolo = <T,>(valor: Relacion<T> | undefined): T | null => (Array.isArray(valor) ? valor[0] ?? null : valor ?? null);

interface FilaFeedback {
  id: string;
  audio_url: string | null;
  transcripcion: string | null;
  resumen_estructurado: ResumenEstructurado | string | null;
  resumen_aprobado: boolean | null;
  resumen_escrito: string | null;
  enviado_en: string | null;
}

interface FilaEvidencia {
  id: string;
  estado: string;
  paciente_id: string;
  titulo: string | null;
  instrucciones: string | null;
  comentario_familia: string | null;
  video_url: string | null;
  fecha_envio: string | null;
  visto_por_terapeuta_en: string | null;
  pacientes: Relacion<{ nombre_nino: string; identificador: string | null }>;
  modulos: Relacion<{ titulo: string }>;
  feedbacks: Relacion<FilaFeedback>;
}

// El resumen de la IA a veces llega guardado como texto JSON (incluso dos veces)
const leerResumen = (valor: FilaFeedback['resumen_estructurado']): ResumenEstructurado | null => {
  let resumen: unknown = valor;
  try {
    while (typeof resumen === 'string') resumen = JSON.parse(resumen);
  } catch {
    return null;
  }
  return resumen && typeof resumen === 'object' ? (resumen as ResumenEstructurado) : null;
};

const aFeedback = (f: FilaFeedback | null): FeedbackDeEvidencia | null =>
  f
    ? {
        id: f.id,
        audioUrl: f.audio_url,
        transcripcion: f.transcripcion,
        resumen: leerResumen(f.resumen_estructurado),
        resumenAprobado: f.resumen_aprobado,
        resumenEscrito: f.resumen_escrito,
        enviadoEn: f.enviado_en,
      }
    : null;

// Prácticas enviadas por las familias a esta terapeuta, la más reciente primero
export const obtenerBandejaEvidencias = async (terapeutaId: string): Promise<Evidencia[]> => {
  const { data, error } = await supabase
    .from('tareas')
    .select(
      `id, estado, paciente_id, titulo, instrucciones, comentario_familia, video_url, fecha_envio, visto_por_terapeuta_en,
       pacientes ( nombre_nino, identificador ),
       modulos ( titulo ),
       feedbacks ( id, audio_url, transcripcion, resumen_estructurado, resumen_aprobado, resumen_escrito, enviado_en )`,
    )
    .eq('terapeuta_id', terapeutaId)
    .in('estado', ['completada', 'evaluada'])
    .order('fecha_envio', { ascending: false });

  if (error) throw new Error('No se pudieron cargar las evidencias: ' + error.message);
  const filas = (data ?? []) as FilaEvidencia[];
  if (filas.length === 0) return [];

  // «Tarea #N»: se cuentan todas las prácticas de cada niño (también las pendientes), por orden de encargo
  const pacientes = [...new Set(filas.map((f) => f.paciente_id))];
  const { data: todas, error: errorOrden } = await supabase
    .from('tareas')
    .select('id, paciente_id, fecha_asignacion')
    .in('paciente_id', pacientes)
    .order('fecha_asignacion', { ascending: true })
    .order('id', { ascending: true });
  if (errorOrden) throw new Error('No se pudieron numerar las prácticas: ' + errorOrden.message);

  const numeros = new Map<string, number>();
  const contador = new Map<string, number>();
  for (const t of (todas ?? []) as { id: string; paciente_id: string }[]) {
    const n = (contador.get(t.paciente_id) ?? 0) + 1;
    contador.set(t.paciente_id, n);
    numeros.set(t.id, n);
  }

  return filas.map((f) => {
    const paciente = unoSolo(f.pacientes);
    const modulo = unoSolo(f.modulos)?.titulo ?? 'Práctica';
    return {
      id: f.id,
      estado: f.estado === 'evaluada' ? 'revisada' : 'por-revisar',
      pacienteId: f.paciente_id,
      nino: paciente?.nombre_nino ?? 'Paciente',
      identificador: paciente?.identificador ?? '',
      modulo,
      titulo: f.titulo?.trim() || modulo,
      numero: numeros.get(f.id) ?? 1,
      instrucciones: f.instrucciones?.trim() || null,
      comentarioFamilia: f.comentario_familia?.trim() || null,
      videoUrl: f.video_url,
      fechaEnvio: f.fecha_envio,
      nueva: f.estado === 'completada' && !f.visto_por_terapeuta_en,
      feedback: aFeedback(unoSolo(f.feedbacks)),
    };
  });
};

// Busca por identificador del niño («#0683…» o sin «#»), por su nombre, por el título o por el módulo,
// sin tener en cuenta mayúsculas ni tildes
const normalizar = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export const filtrarEvidencias = (lista: Evidencia[], busqueda: string): Evidencia[] => {
  const q = normalizar(busqueda).replace(/^#/, '');
  if (!q) return lista;
  return lista.filter(
    (e) =>
      e.identificador.includes(q) ||
      normalizar(e.nino).includes(q) ||
      normalizar(e.titulo).includes(q) ||
      normalizar(e.modulo).includes(q),
  );
};

// Texto que ve la familia como feedback escrito: el que aprobó la terapeuta (con el resumen de la IA)
// o el que escribió ella en lugar del resumen
export const textoDelFeedback = (f: FeedbackDeEvidencia | null): string | null => {
  if (!f) return null;
  return (f.resumenAprobado ? f.transcripcion : f.resumenEscrito ?? f.transcripcion)?.trim() || null;
};

// Las secciones del resumen de la IA, tal y como se muestran y se editan
export const SECCIONES_RESUMEN: { clave: 'punto_fuerte' | 'a_mejorar' | 'foco_semana'; titulo: string }[] = [
  { clave: 'punto_fuerte', titulo: 'Punto fuerte' },
  { clave: 'a_mejorar', titulo: 'A mejorar' },
  { clave: 'foco_semana', titulo: 'Foco de esta semana' },
];

// El foco de la semana llega con dos nombres según la versión de la función de IA
export const textoDeSeccion = (r: ResumenEstructurado | null, clave: (typeof SECCIONES_RESUMEN)[number]['clave']) =>
  (clave === 'foco_semana' ? r?.foco_semana ?? r?.foco_proxima_semana : r?.[clave])?.trim() ?? '';

// Cada punto del resumen en su línea (la IA suele separarlos con saltos de línea o con «- »)
export const puntosDe = (texto: string): string[] =>
  texto
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
