import { supabase } from '../utils/supabase';
import { FeedbackResumen } from './feedbackService';
import { esTareaNueva, esFeedbackNuevo } from './panelFamiliaService';
import { esUltimoDiaDePlazo } from './plazoTareaService';

// UT 1139 · Novedades de las prácticas: tareas y feedbacks sin abrir (familia) y entregas sin abrir (terapeuta).
// Guardan en la propia práctica cuándo la vio cada parte (tareas.visto_por_familia_en / visto_por_terapeuta_en).

// Los avisos de «visto» se propagan también a las pantallas de esta misma sesión sin esperar al tiempo real
const oyentes = new Set<() => void>();
const avisarCambio = () => oyentes.forEach((oyente) => oyente());

interface FilaNovedadFamilia {
  estado: string;
  fecha_limite?: string | null;
  visto_por_familia_en: string | null;
  feedbacks: Pick<FeedbackResumen, 'enviado_en' | 'fecha_evaluacion'> | Pick<FeedbackResumen, 'enviado_en' | 'fecha_evaluacion'>[] | null;
}

// Cuántas prácticas del paciente traen algo nuevo: una tarea sin abrir, un feedback sin ver o un aviso de último día
export const contarNovedadesDeLaFamilia = async (pacienteId: string, hoy: Date = new Date()): Promise<number> => {
  const { data, error } = await supabase
    .from('tareas')
    .select('estado, fecha_limite, visto_por_familia_en, feedbacks ( enviado_en, fecha_evaluacion )')
    .eq('paciente_id', pacienteId);
  if (error) throw new Error('Error al contar las novedades: ' + error.message);

  return ((data ?? []) as FilaNovedadFamilia[]).filter((fila) => {
    const feedback = Array.isArray(fila.feedbacks) ? (fila.feedbacks[0] ?? null) : fila.feedbacks;
    const practica = {
      estado: fila.estado,
      fecha_limite: fila.fecha_limite,
      visto_por_familia_en: fila.visto_por_familia_en,
      feedback,
    };
    return esTareaNueva(practica, hoy) || esFeedbackNuevo(practica) || esUltimoDiaDePlazo(practica, hoy);
  }).length;
};

// Cuántas entregas de la terapeuta están sin abrir: prácticas «Enviadas» que aún no ha visto
export const contarEntregasNuevasDeLaTerapeuta = async (terapeutaId: string): Promise<number> => {
  const { data, error } = await supabase
    .from('tareas')
    .select('id')
    .eq('terapeuta_id', terapeutaId)
    .eq('estado', 'completada')
    .is('visto_por_terapeuta_en', null);
  if (error) throw new Error('Error al contar las entregas nuevas: ' + error.message);
  return (data ?? []).length;
};

// La familia abre una práctica: la tarea deja de ser nueva y el feedback enviado hasta ahora, también
export const marcarPracticaVistaPorLaFamilia = async (practicaId: string): Promise<string> => {
  const ahora = new Date().toISOString();
  const { error } = await supabase.from('tareas').update({ visto_por_familia_en: ahora }).eq('id', practicaId);
  if (error) throw new Error('No se pudo marcar la práctica como vista: ' + error.message);
  avisarCambio();
  return ahora;
};

// La terapeuta abre una entrega: deja de contar como nueva
export const marcarEntregaVistaPorLaTerapeuta = async (practicaId: string): Promise<string> => {
  const ahora = new Date().toISOString();
  const { error } = await supabase.from('tareas').update({ visto_por_terapeuta_en: ahora }).eq('id', practicaId);
  if (error) throw new Error('No se pudo marcar la entrega como vista: ' + error.message);
  avisarCambio();
  return ahora;
};

let contadorDeCanales = 0;

// Tiempo real: avisa cuando cambia una práctica (se asigna, se envía, recibe feedback o se marca como vista).
// `columna` es el filtro de la vista: la familia escucha por paciente y la terapeuta por terapeuta.
export const suscribirseANovedades = (
  columna: 'paciente_id' | 'terapeuta_id',
  id: string,
  alCambiar: () => void,
): (() => void) => {
  oyentes.add(alCambiar);
  const canal = supabase
    .channel(`novedades-${columna}-${id}-${++contadorDeCanales}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tareas', filter: `${columna}=eq.${id}` }, () =>
      alCambiar(),
    )
    .subscribe();

  return () => {
    oyentes.delete(alCambiar);
    supabase.removeChannel(canal);
  };
};
