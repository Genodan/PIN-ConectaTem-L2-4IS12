import { supabase } from '../utils/supabase';
import { inicioDelDia, aTextoISO } from './calendarioService';
import { PatronModulo, patronDeModulo } from './inicioTerapeutaService';
import { ModuloPractica, PracticaFamilia } from './panelFamiliaService';
import { calcularRacha } from './rachaService';

// Nueva interfaz (KAIRÓS) · Lógica y datos del inicio de la familia (Figma: «INICIO - FAMILIA»).

export const TODOS_LOS_PATRONES: PatronModulo[] = [
  'intencion-comunicativa',
  'reloj-de-la-calma',
  'el-espejo',
  'manos-a-la-obra',
  'mis-primeras-palabras',
];

const COLOR_POR_PATRON: Record<PatronModulo, string> = {
  'intencion-comunicativa': '#FFB500',
  'reloj-de-la-calma': '#FC6E48',
  'el-espejo': '#FFB500',
  'manos-a-la-obra': '#FC6E48',
  'mis-primeras-palabras': '#8EBFE8',
};

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const ESTADOS_COMPLETADOS = ['completada', 'evaluada'];

export interface InfoExtraPaciente {
  nombreCompleto: string | null;
  nombreTerapeuta: string | null;
}

export interface ResumenInicioFamilia {
  completadas: number;
  pendientes: number;
  logros: number;
  destacada: PracticaFamilia | null;
  pendientesOrdenadas: PracticaFamilia[];
  tareasRecientes: PracticaFamilia[];
  modulos: ModuloPractica[];
}

// Patrón de un módulo: si es del catálogo oficial usa el suyo; si es personalizado elige uno de los 5
// de forma pseudoaleatoria estable según su id (para no cambiar en cada hover o render).
export const patronDeModuloOAzar = (moduloId: string, titulo: string): PatronModulo => {
  const conocido = patronDeModulo(titulo);
  if (conocido) return conocido;

  const semilla = moduloId || titulo || 'custom';
  let hash = 0;
  for (let i = 0; i < semilla.length; i++) {
    hash = (hash * 31 + semilla.charCodeAt(i)) | 0;
  }
  return TODOS_LOS_PATRONES[Math.abs(hash) % TODOS_LOS_PATRONES.length];
};

export const colorBaseDePatron = (patron: PatronModulo): string => COLOR_POR_PATRON[patron] ?? '#FC6E48';

// Tareas sin hacer (pendientes) ordenadas por orden de llegada (las más antiguas primero).
// Si una tarea no tiene fecha de asignación, va al final conservando su orden relativo.
export const pendientesEnOrdenDeLlegada = (practicas: PracticaFamilia[]): PracticaFamilia[] => {
  const tiempo = (p: PracticaFamilia) => {
    const t = p.fecha_asignacion ? Date.parse(p.fecha_asignacion) : NaN;
    return Number.isNaN(t) ? Infinity : t;
  };

  return practicas
    .filter((p) => p.estado === 'pendientes')
    .sort((a, b) => {
      const ta = tiempo(a);
      const tb = tiempo(b);
      if (ta === tb) return 0;
      return ta - tb;
    });
};

// Módulos únicos de los que el paciente tiene o ha tenido tareas.
export const modulosConTareasDelPaciente = (practicas: PracticaFamilia[]): ModuloPractica[] => {
  const vistos = new Map<string, ModuloPractica>();
  for (const p of practicas) {
    if (!p.modulos?.id) continue;
    if (!vistos.has(p.modulos.id)) {
      vistos.set(p.modulos.id, p.modulos);
    }
  }
  return [...vistos.values()];
};

// Logros conseguidos: insignias automáticas de racha + insignias concedidas en feedbacks evaluados.
export const contarLogros = (practicas: PracticaFamilia[]): number => {
  const racha = calcularRacha(practicas);
  const insigniasFeedback = practicas.filter(
    (p) => p.estado === 'evaluada' && !!p.feedback?.insignia?.trim(),
  ).length;
  return racha.insignias.length + insigniasFeedback;
};

// Resumen completo que alimenta las tarjetas, el banner, «Mis tareas», «Tu semana» y «Mis módulos».
export const construirResumenInicioFamilia = (practicas: PracticaFamilia[]): ResumenInicioFamilia => {
  const completadas = practicas.filter((p) => ESTADOS_COMPLETADOS.includes(p.estado)).length;
  const pendientesOrdenadas = pendientesEnOrdenDeLlegada(practicas);
  const logros = contarLogros(practicas);
  const destacada = pendientesOrdenadas[0] ?? null;
  const modulos = modulosConTareasDelPaciente(practicas);

  // Para «Mis tareas», mostramos las más recientes (pendientes y completadas) manteniendo el orden por fecha desc
  const tareasRecientes = [...practicas].sort((a, b) => {
    const ta = a.fecha_asignacion ? Date.parse(a.fecha_asignacion) : -Infinity;
    const tb = b.fecha_asignacion ? Date.parse(b.fecha_asignacion) : -Infinity;
    const va = Number.isNaN(ta) ? -Infinity : ta;
    const vb = Number.isNaN(tb) ? -Infinity : tb;
    return vb - va;
  });

  return {
    completadas,
    pendientes: pendientesOrdenadas.length,
    logros,
    destacada,
    pendientesOrdenadas,
    tareasRecientes,
    modulos,
  };
};

// Días con actividad (tareas asignadas o enviadas) agrupados por clave «AAAA-MM-DD» para los puntos del calendario.
export const conteoActividadPorDia = (practicas: PracticaFamilia[]): Map<string, number> => {
  const mapa = new Map<string, number>();
  const sumar = (iso: string | null | undefined) => {
    if (!iso) return;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    const clave = aTextoISO(d);
    mapa.set(clave, (mapa.get(clave) ?? 0) + 1);
  };

  for (const p of practicas) {
    sumar(p.fecha_asignacion);
    if (p.fecha_envio && p.fecha_envio !== p.fecha_asignacion) {
      sumar(p.fecha_envio);
    }
  }
  return mapa;
};

// Formato compacto de fecha para las tarjetas y la agenda: «Hoy, 17:00h» · «Ayer, 10:30h» · «10 nov, 12:00h»
const dos = (n: number) => String(n).padStart(2, '0');

export const fechaCortaTarea = (iso: string | null | undefined, hoy: Date = new Date()): string => {
  if (!iso) return 'Sin fecha';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return 'Sin fecha';

  const dHoy = inicioDelDia(hoy).getTime();
  const dFecha = inicioDelDia(f).getTime();
  const dif = Math.round((dHoy - dFecha) / 86_400_000);
  const hora = `${dos(f.getHours())}:${dos(f.getMinutes())}h`;

  if (dif === 0) return `Hoy, ${hora}`;
  if (dif === 1) return `Ayer, ${hora}`;
  if (dif === -1) return `Mañana, ${hora}`;
  return `${f.getDate()} ${MESES_CORTOS[f.getMonth()]}, ${hora}`;
};

export const fechaDiaMes = (fecha: Date): string => `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]}`;

// Consulta opcional de apellidos y nombre de la terapeuta asignada (para la cabecera y el banner).
// Nunca lanza error hacia la UI si falla o está sin mock en pruebas.
export const obtenerInfoExtraPaciente = async (pacienteId: string): Promise<InfoExtraPaciente> => {
  try {
    const { data, error } = await supabase
      .from('pacientes')
      .select('nombre_nino, apellidos, terapeuta_asignado_id')
      .eq('id', pacienteId)
      .single();

    if (error || !data) {
      return { nombreCompleto: null, nombreTerapeuta: null };
    }

    const fila = data as {
      nombre_nino: string;
      apellidos?: string | null;
      terapeuta_asignado_id?: string | null;
    };
    const primerApellido = fila.apellidos?.trim().split(/\s+/)[0];
    const nombreCompleto = primerApellido ? `${fila.nombre_nino} ${primerApellido}` : fila.nombre_nino;

    let nombreTerapeuta: string | null = null;
    if (fila.terapeuta_asignado_id) {
      const { data: ter } = await supabase
        .from('terapeutas')
        .select('nombre')
        .eq('id', fila.terapeuta_asignado_id)
        .single();
      if (ter && (ter as { nombre?: string }).nombre) {
        nombreTerapeuta = (ter as { nombre: string }).nombre;
      }
    }

    return { nombreCompleto, nombreTerapeuta };
  } catch {
    return { nombreCompleto: null, nombreTerapeuta: null };
  }
};
