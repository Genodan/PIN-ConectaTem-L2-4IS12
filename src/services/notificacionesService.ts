import { supabase } from '../utils/supabase';
import { esFeedbackNuevo, esTareaNueva } from './panelFamiliaService';
import { esUltimoDiaDePlazo, formatearFechaLimite } from './plazoTareaService';

// UT 1139 · Lista de notificaciones de la campana. No se guarda nada: es lo que sigue sin leer o sin ver
// (mensajes con `leido` en false, tareas y feedbacks sin abrir, entregas sin abrir y avisos de último día de plazo).

export type TipoNotificacion = 'mensaje' | 'tarea' | 'feedback' | 'entrega' | 'recordatorio';

export interface Notificacion {
  id: string;
  tipo: TipoNotificacion;
  titulo: string;
  detalle: string | null;
  fecha: string | null;
  // Pantalla a la que lleva al pulsarla
  destino: { pathname: string; params?: Record<string, string> };
}

function unoSolo<T>(valor: T | T[] | null | undefined): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor ?? null;
}

const recortar = (texto: string | null | undefined, maximo = 80) => {
  const limpio = (texto ?? '').replace(/\s+/g, ' ').trim();
  return limpio.length > maximo ? `${limpio.slice(0, maximo - 1)}…` : limpio || null;
};

const textoMensajes = (n: number) => (n === 1 ? '1 mensaje nuevo' : `${n} mensajes nuevos`);

// De más reciente a más antigua (las que no tienen fecha, al final)
const porFecha = (a: Notificacion, b: Notificacion) => (b.fecha ? Date.parse(b.fecha) : 0) - (a.fecha ? Date.parse(a.fecha) : 0);

interface FilaMensaje {
  terapeuta_id: string;
  paciente_id: string;
  texto: string;
  fecha_envio: string;
}

// Agrupa los mensajes sin leer por conversación: cuántos hay, y el texto y la fecha del último
const agruparMensajes = (filas: FilaMensaje[], clave: 'terapeuta_id' | 'paciente_id') => {
  const grupos = new Map<string, { cantidad: number; ultimo: FilaMensaje }>();
  for (const fila of filas) {
    const actual = grupos.get(fila[clave]);
    if (!actual) grupos.set(fila[clave], { cantidad: 1, ultimo: fila });
    else
      grupos.set(fila[clave], {
        cantidad: actual.cantidad + 1,
        ultimo: Date.parse(fila.fecha_envio) > Date.parse(actual.ultimo.fecha_envio) ? fila : actual.ultimo,
      });
  }
  return grupos;
};

// ---- Familia: mensajes de la terapeuta, tareas nuevas, feedbacks nuevos y recordatorios de último día ----
export const obtenerNotificacionesDeLaFamilia = async (
  pacienteId: string,
  hoy: Date = new Date(),
): Promise<Notificacion[]> => {
  const [mensajes, tareas] = await Promise.all([
    supabase
      .from('mensajes')
      .select('terapeuta_id, paciente_id, texto, fecha_envio')
      .eq('paciente_id', pacienteId)
      .eq('enviado_por', 'terapeuta')
      .eq('leido', false),
    supabase
      .from('tareas')
      .select('id, estado, fecha_asignacion, fecha_limite, visto_por_familia_en, modulos ( titulo ), feedbacks ( enviado_en, fecha_evaluacion )')
      .eq('paciente_id', pacienteId),
  ]);
  if (mensajes.error) throw new Error('No se pudieron cargar las notificaciones: ' + mensajes.error.message);
  if (tareas.error) throw new Error('No se pudieron cargar las notificaciones: ' + tareas.error.message);

  const notificaciones: Notificacion[] = [];

  const grupos = agruparMensajes((mensajes.data ?? []) as FilaMensaje[], 'terapeuta_id');
  if (grupos.size > 0) {
    const { data: terapeutas } = await supabase.from('terapeutas').select('id, nombre').in('id', [...grupos.keys()]);
    const nombres = new Map(((terapeutas ?? []) as { id: string; nombre: string }[]).map((t) => [t.id, t.nombre]));
    grupos.forEach(({ cantidad, ultimo }, terapeutaId) => {
      notificaciones.push({
        id: `mensajes-${terapeutaId}`,
        tipo: 'mensaje',
        titulo: `${textoMensajes(cantidad)} de ${nombres.get(terapeutaId) ?? 'tu terapeuta'}`,
        detalle: recortar(ultimo.texto),
        fecha: ultimo.fecha_envio,
        destino: { pathname: '/familia/mensajes' },
      });
    });
  }

  type FilaTarea = {
    id: string;
    estado: string;
    fecha_asignacion: string | null;
    fecha_limite?: string | null;
    visto_por_familia_en: string | null;
    modulos: { titulo: string } | { titulo: string }[] | null;
    feedbacks: { enviado_en: string | null; fecha_evaluacion: string | null } | { enviado_en: string | null; fecha_evaluacion: string | null }[] | null;
  };
  for (const fila of (tareas.data ?? []) as FilaTarea[]) {
    const modulo = unoSolo(fila.modulos)?.titulo ?? 'Práctica';
    const feedback = unoSolo(fila.feedbacks);
    const practica = {
      estado: fila.estado,
      visto_por_familia_en: fila.visto_por_familia_en,
      fecha_limite: fila.fecha_limite,
      feedback,
    };
    const destino = { pathname: '/familia/tareas', params: { tareaId: fila.id } };
    // Recordatorio el último día del plazo (solo si sigue pendiente; si ya se entregó, no salta)
    if (esUltimoDiaDePlazo(practica, hoy)) {
      const fechaTexto = formatearFechaLimite(fila.fecha_limite);
      notificaciones.push({
        id: `plazo-${fila.id}`,
        tipo: 'recordatorio',
        titulo: 'Último día para realizar la tarea',
        detalle: fechaTexto ? `${modulo} · Vence hoy (${fechaTexto})` : `${modulo} · Vence hoy`,
        fecha: hoy.toISOString(),
        destino,
      });
    }
    if (esTareaNueva(practica, hoy)) {
      notificaciones.push({
        id: `tarea-${fila.id}`,
        tipo: 'tarea',
        titulo: 'Tarea nueva',
        detalle: modulo,
        fecha: fila.fecha_asignacion,
        destino,
      });
    }
    if (esFeedbackNuevo(practica)) {
      notificaciones.push({
        id: `feedback-${fila.id}`,
        tipo: 'feedback',
        titulo: 'Feedback nuevo',
        detalle: modulo,
        fecha: feedback?.enviado_en ?? feedback?.fecha_evaluacion ?? null,
        destino,
      });
    }
  }

  return notificaciones.sort(porFecha);
};

// ---- Terapeuta: mensajes de las familias y entregas sin abrir ----
export const obtenerNotificacionesDeLaTerapeuta = async (terapeutaId: string): Promise<Notificacion[]> => {
  const [mensajes, entregas] = await Promise.all([
    supabase
      .from('mensajes')
      .select('terapeuta_id, paciente_id, texto, fecha_envio')
      .eq('terapeuta_id', terapeutaId)
      .eq('enviado_por', 'paciente')
      .eq('leido', false),
    supabase
      .from('tareas')
      .select('id, fecha_envio, pacientes ( nombre_nino ), modulos ( titulo )')
      .eq('terapeuta_id', terapeutaId)
      .eq('estado', 'completada')
      .is('visto_por_terapeuta_en', null),
  ]);
  if (mensajes.error) throw new Error('No se pudieron cargar las notificaciones: ' + mensajes.error.message);
  if (entregas.error) throw new Error('No se pudieron cargar las notificaciones: ' + entregas.error.message);

  const notificaciones: Notificacion[] = [];

  const grupos = agruparMensajes((mensajes.data ?? []) as FilaMensaje[], 'paciente_id');
  if (grupos.size > 0) {
    const { data: pacientes } = await supabase.from('pacientes').select('id, nombre_nino').in('id', [...grupos.keys()]);
    const nombres = new Map(((pacientes ?? []) as { id: string; nombre_nino: string }[]).map((p) => [p.id, p.nombre_nino]));
    grupos.forEach(({ cantidad, ultimo }, pacienteId) => {
      notificaciones.push({
        id: `mensajes-${pacienteId}`,
        tipo: 'mensaje',
        titulo: `${textoMensajes(cantidad)} · ${nombres.get(pacienteId) ?? 'Paciente'}`,
        detalle: recortar(ultimo.texto),
        fecha: ultimo.fecha_envio,
        destino: { pathname: '/terapeuta/pacientes', params: { paciente: pacienteId } },
      });
    });
  }

  type FilaEntrega = {
    id: string;
    fecha_envio: string | null;
    pacientes: { nombre_nino: string } | { nombre_nino: string }[] | null;
    modulos: { titulo: string } | { titulo: string }[] | null;
  };
  for (const fila of (entregas.data ?? []) as FilaEntrega[]) {
    notificaciones.push({
      id: `entrega-${fila.id}`,
      tipo: 'entrega',
      titulo: `Entrega nueva · ${unoSolo(fila.pacientes)?.nombre_nino ?? 'Paciente'}`,
      detalle: unoSolo(fila.modulos)?.titulo ?? 'Práctica',
      fecha: fila.fecha_envio,
      destino: { pathname: '/terapeuta/evidencias' },
    });
  }

  return notificaciones.sort(porFecha);
};
