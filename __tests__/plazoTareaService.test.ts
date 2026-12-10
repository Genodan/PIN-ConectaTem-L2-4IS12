import {
  esUltimoDiaDePlazo,
  estaTareaVencida,
  fechaLimiteADate,
  formatearFechaLimite,
  parsearFechaLimite,
} from '../src/services/plazoTareaService';
import { obtenerNotificacionesDeLaFamilia } from '../src/services/notificacionesService';
import { hitoDeLaPractica, hitosPorDia, marcasPorDia } from '../src/services/hitosCalendarioService';
import { diasConTareasVencidas, pendientesEnOrdenDeLlegada } from '../src/services/inicioFamiliaService';
import { crearPractica } from '../src/services/practicasService';
import { enviarPractica } from '../src/services/tareasService';
import { PracticaFamilia } from '../src/services/panelFamiliaService';
import { supabase } from '../src/utils/supabase';

jest.mock('../src/utils/supabase', () => ({
  supabase: { from: jest.fn(), storage: { from: jest.fn() } },
}));

const from = supabase.from as jest.Mock;
const HOY = new Date(2026, 11, 10, 12, 0, 0); // 10/12/2026

const consulta = (resultado: { data?: unknown; error?: { message: string } | null }) => {
  const cadena: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const metodo of ['select', 'eq', 'is', 'in', 'insert']) cadena[metodo] = jest.fn(() => cadena);
  cadena.then = (alResolver: (r: unknown) => unknown) =>
    Promise.resolve({ data: null, error: null, ...resultado }).then(alResolver);
  return cadena;
};

const practicaBase = (extra: Partial<PracticaFamilia> = {}): PracticaFamilia => ({
  id: 't-1',
  estado: 'pendientes',
  fecha_asignacion: '2026-12-01T10:00:00Z',
  fecha_envio: null,
  fecha_limite: null,
  modulos: { id: 'm-1', titulo: 'El Espejo', objetivo: null, video_guia_url: null, ideas_materiales: null },
  feedback: null,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  from.mockReset();
});

describe('plazoTareaService · validación y reglas de fecha límite', () => {
  it('permite dejar la fecha límite vacía (opcional) y solo acepta días a partir de mañana', () => {
    expect(parsearFechaLimite('', HOY)).toBeNull();
    expect(parsearFechaLimite('   ', HOY)).toBeNull();
    expect(parsearFechaLimite('11/12/2026', HOY)).toBe('2026-12-11');
    expect(parsearFechaLimite('25/12/2026', HOY)).toBe('2026-12-25');
    expect(() => parsearFechaLimite('2026-12-25', HOY)).toThrow('formato DD/MM/AAAA');
    expect(() => parsearFechaLimite('31/02/2026', HOY)).toThrow('no es una fecha válida');
    expect(() => parsearFechaLimite('10/12/2026', HOY)).toThrow('a partir de mañana');
    expect(() => parsearFechaLimite('09/12/2026', HOY)).toThrow('a partir de mañana');
  });

  it('formatea y convierte fechas límite sin desfases de zona horaria', () => {
    const d = fechaLimiteADate('2026-12-10');
    expect(d?.getFullYear()).toBe(2026);
    expect(d?.getMonth()).toBe(11);
    expect(d?.getDate()).toBe(10);
    expect(formatearFechaLimite('2026-12-10')).toBe('10/12/2026');
    expect(formatearFechaLimite(null)).toBeNull();
  });

  it('esUltimoDiaDePlazo solo salta el día límite si sigue pendiente (nunca si ya se completó)', () => {
    expect(esUltimoDiaDePlazo({ estado: 'pendientes', fecha_limite: '2026-12-10' }, HOY)).toBe(true);
    expect(esUltimoDiaDePlazo({ estado: 'pendientes', fecha_limite: '2026-12-11' }, HOY)).toBe(false);
    expect(esUltimoDiaDePlazo({ estado: 'pendientes', fecha_limite: '2026-12-09' }, HOY)).toBe(false);
    expect(esUltimoDiaDePlazo({ estado: 'completada', fecha_limite: '2026-12-10' }, HOY)).toBe(false);
    expect(esUltimoDiaDePlazo({ estado: 'evaluada', fecha_limite: '2026-12-10' }, HOY)).toBe(false);
    expect(esUltimoDiaDePlazo({ estado: 'pendientes', fecha_limite: null }, HOY)).toBe(false);
  });

  it('estaTareaVencida solo es true cuando ha pasado el día límite y no se realizó', () => {
    expect(estaTareaVencida({ estado: 'pendientes', fecha_limite: '2026-12-09' }, HOY)).toBe(true);
    expect(estaTareaVencida({ estado: 'pendientes', fecha_limite: '2026-12-10' }, HOY)).toBe(false);
    expect(estaTareaVencida({ estado: 'pendientes', fecha_limite: '2026-12-15' }, HOY)).toBe(false);
    expect(estaTareaVencida({ estado: 'completada', fecha_limite: '2026-12-09' }, HOY)).toBe(false);
    expect(estaTareaVencida({ estado: 'evaluada', fecha_limite: '2026-12-09' }, HOY)).toBe(false);
    expect(estaTareaVencida({ estado: 'pendientes', fecha_limite: null }, HOY)).toBe(false);
  });
});

describe('Notificaciones de último día y calendario de vencidas', () => {
  it('emite notificación de último día para una tarea pendiente que vence hoy y NO la emite si ya fue realizada', async () => {
    from.mockImplementation((tabla: string) => {
      if (tabla === 'tareas') {
        return consulta({
          data: [
            {
              id: 'vence-hoy',
              estado: 'pendientes',
              fecha_asignacion: '2026-12-05T10:00:00Z',
              fecha_limite: '2026-12-10',
              visto_por_familia_en: '2026-12-06T10:00:00Z',
              modulos: { titulo: 'El Espejo' },
              feedbacks: null,
            },
            {
              id: 'ya-hecha',
              estado: 'completada',
              fecha_asignacion: '2026-12-05T10:00:00Z',
              fecha_limite: '2026-12-10',
              visto_por_familia_en: '2026-12-06T10:00:00Z',
              modulos: { titulo: 'Manos a la Obra' },
              feedbacks: null,
            },
            {
              id: 'vence-manana',
              estado: 'pendientes',
              fecha_asignacion: '2026-12-05T10:00:00Z',
              fecha_limite: '2026-12-11',
              visto_por_familia_en: '2026-12-06T10:00:00Z',
              modulos: { titulo: 'El Reloj de la Calma' },
              feedbacks: null,
            },
          ],
        });
      }
      return consulta({ data: [] });
    });

    const lista = await obtenerNotificacionesDeLaFamilia('pac-1', HOY);

    expect(lista).toEqual([
      expect.objectContaining({
        id: 'plazo-vence-hoy',
        tipo: 'recordatorio',
        titulo: 'Último día para realizar la tarea',
        detalle: 'El Espejo · Vence hoy (10/12/2026)',
        destino: { pathname: '/familia/tareas', params: { tareaId: 'vence-hoy' } },
      }),
    ]);
  });

  it('marca el día vencido en el calendario de hitos y en el del inicio, y excluye las vencidas de las pendientes realizables', () => {
    const vencida = practicaBase({ id: 't-vencida', estado: 'pendientes', fecha_limite: '2026-12-08' });
    const activa = practicaBase({ id: 't-activa', estado: 'pendientes', fecha_limite: '2026-12-12' });
    const hecha = practicaBase({
      id: 't-hecha',
      estado: 'completada',
      fecha_envio: '2026-12-07T12:00:00Z',
      fecha_limite: '2026-12-08',
    });

    const hito = hitoDeLaPractica(vencida, HOY);
    expect(hito?.tipo).toBe('vencida');

    const dias = hitosPorDia([vencida, activa, hecha], HOY);
    expect(marcasPorDia(dias)['2026-12-08']).toEqual(['vencida']);
    expect(marcasPorDia(dias)['2026-12-07']).toEqual(['enviada']);
    expect(marcasPorDia(dias)['2026-12-12']).toBeUndefined();

    const mapaVencidas = diasConTareasVencidas([vencida, activa, hecha], HOY);
    expect(mapaVencidas.get('2026-12-08')).toBe(1);
    expect(mapaVencidas.size).toBe(1);

    const realizables = pendientesEnOrdenDeLlegada([vencida, activa, hecha], HOY);
    expect(realizables.map((p) => p.id)).toEqual(['t-activa']);
  });

  it('guarda fecha_limite al crear una práctica cuando se indica y bloquea enviarPractica si el plazo venció', async () => {
    const mockSelect = jest.fn().mockResolvedValue({ data: [{ id: 't-nueva', fecha_limite: '2026-12-20' }], error: null });
    const mockInsert = jest.fn().mockReturnValue({ select: mockSelect });
    from.mockReturnValue({ insert: mockInsert });

    await crearPractica({
      terapeutaId: 'ter-1',
      pacienteId: 'pac-1',
      moduloId: 'mod-1',
      fechaLimite: '2026-12-20',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        fecha_limite: '2026-12-20',
      }),
    );

    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(
      enviarPractica('t-vencida', 'file:///video.mp4', '', '2020-01-01'),
    ).rejects.toThrow('El plazo para realizar esta tarea ha vencido');
    jest.restoreAllMocks();
  });
});
