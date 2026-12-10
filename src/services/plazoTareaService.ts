import { aTextoISO, inicioDelDia } from './calendarioService';

// Lógica pura de fechas límite de las prácticas (tareas.fecha_limite, formato AAAA-MM-DD). Sin React.

const ESTADO_PENDIENTE = 'pendientes';

export interface TareaConPlazo {
  estado: string;
  fecha_limite?: string | null;
}

/**
 * Convierte una fecha límite guardada en Supabase («AAAA-MM-DD» o ISO) a Date local a las 00:00.
 * Devuelve null si está vacía o no es válida.
 */
export const fechaLimiteADate = (fechaLimite?: string | null): Date | null => {
  if (!fechaLimite) return null;
  const limpio = fechaLimite.trim();
  if (!limpio) return null;

  const isoSoloFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(limpio);
  if (isoSoloFecha) {
    const anio = Number(isoSoloFecha[1]);
    const mes = Number(isoSoloFecha[2]);
    const dia = Number(isoSoloFecha[3]);
    const fecha = new Date(anio, mes - 1, dia);
    if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) {
      return null;
    }
    return fecha;
  }

  const fecha = new Date(limpio);
  return Number.isNaN(fecha.getTime()) ? null : inicioDelDia(fecha);
};

/** Primer día seleccionable para una nueva fecha límite: mañana a las 00:00 (hoy y días anteriores no valen). */
export const mananaDesde = (hoy: Date = new Date()): Date => {
  const base = inicioDelDia(hoy);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
};

/**
 * Valida y convierte la fecha escrita por la terapeuta («DD/MM/AAAA») a «AAAA-MM-DD».
 * - Si está vacía, devuelve null (la fecha límite es opcional).
 * - Si tiene formato inválido o fecha inexistente, lanza error legible.
 * - Si es anterior a mañana (hoy o días pasados), lanza error legible.
 */
export const parsearFechaLimite = (texto?: string | null, hoy: Date = new Date()): string | null => {
  const limpio = (texto ?? '').trim();
  if (!limpio) return null;

  const coincidencia = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(limpio);
  if (!coincidencia) {
    throw new Error('La fecha límite debe tener el formato DD/MM/AAAA.');
  }

  const dia = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const anio = Number(coincidencia[3]);
  const fecha = new Date(anio, mes - 1, dia);
  if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) {
    throw new Error('La fecha límite no es una fecha válida.');
  }

  if (inicioDelDia(fecha).getTime() < mananaDesde(hoy).getTime()) {
    throw new Error('La fecha límite debe ser a partir de mañana.');
  }

  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
};

/** Formatea «AAAA-MM-DD» (o Date/ISO) a «DD/MM/AAAA» para mostrar en pantalla. */
export const formatearFechaLimite = (fechaLimite?: string | null): string | null => {
  const fecha = fechaLimiteADate(fechaLimite);
  if (!fecha) return null;
  const d = String(fecha.getDate()).padStart(2, '0');
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}/${fecha.getFullYear()}`;
};

/** Devuelve true cuando hoy es el último día para realizar una tarea pendiente con fecha límite. */
export const esUltimoDiaDePlazo = (tarea: TareaConPlazo, hoy: Date = new Date()): boolean => {
  if (tarea.estado !== ESTADO_PENDIENTE) return false;
  const limite = fechaLimiteADate(tarea.fecha_limite);
  if (!limite) return false;
  return aTextoISO(limite) === aTextoISO(inicioDelDia(hoy));
};

/** Devuelve true cuando ha pasado la fecha límite y la tarea sigue sin realizarse (estado pendiente). */
export const estaTareaVencida = (tarea: TareaConPlazo, hoy: Date = new Date()): boolean => {
  if (tarea.estado !== ESTADO_PENDIENTE) return false;
  const limite = fechaLimiteADate(tarea.fecha_limite);
  if (!limite) return false;
  return inicioDelDia(hoy).getTime() > inicioDelDia(limite).getTime();
};
