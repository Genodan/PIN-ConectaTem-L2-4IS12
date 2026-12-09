import {
  obtenerNotificacionesDeLaFamilia,
  obtenerNotificacionesDeLaTerapeuta,
} from '../src/services/notificacionesService';
import { supabase } from '../src/utils/supabase';

// UT 1139 · Lista de notificaciones de la campana. Supabase simulado; datos inventados.
jest.mock('../src/utils/supabase', () => ({ supabase: { from: jest.fn() } }));
const from = supabase.from as jest.Mock;

const consulta = (resultado: { data?: unknown; error?: { message: string } | null }) => {
  const cadena: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const metodo of ['select', 'eq', 'is', 'in']) cadena[metodo] = jest.fn(() => cadena);
  cadena.then = (alResolver: (r: unknown) => unknown) =>
    Promise.resolve({ data: null, error: null, ...resultado }).then(alResolver);
  return cadena;
};

// Cada tabla responde con sus datos
const tablas = (datos: Record<string, unknown>) =>
  from.mockImplementation((tabla: string) => consulta({ data: datos[tabla] ?? [] }));

beforeEach(() => from.mockReset());

describe('Notificaciones de la familia', () => {
  it('agrupa los mensajes sin leer por terapeuta y lleva a «Mi terapeuta»', async () => {
    tablas({
      mensajes: [
        { terapeuta_id: 't1', paciente_id: 'p1', texto: 'Hola', fecha_envio: '2026-12-07T10:00:00Z' },
        { terapeuta_id: 't1', paciente_id: 'p1', texto: 'Último mensaje', fecha_envio: '2026-12-08T09:00:00Z' },
      ],
      terapeutas: [{ id: 't1', nombre: 'Terapeuta Uno' }],
    });

    const lista = await obtenerNotificacionesDeLaFamilia('p1');

    expect(lista).toEqual([
      expect.objectContaining({
        tipo: 'mensaje',
        titulo: '2 mensajes nuevos de Terapeuta Uno',
        detalle: 'Último mensaje',
        destino: { pathname: '/familia/mensajes' },
      }),
    ]);
  });

  it('una tarea sin abrir y un feedback sin ver llevan a la práctica; lo ya visto no aparece', async () => {
    tablas({
      tareas: [
        { id: 'a', estado: 'pendientes', fecha_asignacion: '2026-12-05T10:00:00Z', visto_por_familia_en: null, modulos: { titulo: 'El Espejo' }, feedbacks: null },
        {
          id: 'b',
          estado: 'evaluada',
          fecha_asignacion: '2026-12-01T10:00:00Z',
          visto_por_familia_en: '2026-12-02T10:00:00Z',
          modulos: { titulo: 'Manos a la Obra' },
          feedbacks: [{ enviado_en: '2026-12-06T10:00:00Z', fecha_evaluacion: '2026-12-06T10:00:00Z' }],
        },
        { id: 'c', estado: 'pendientes', fecha_asignacion: '2026-12-03T10:00:00Z', visto_por_familia_en: '2026-12-04T10:00:00Z', modulos: { titulo: 'Visto' }, feedbacks: null },
      ],
    });

    const lista = await obtenerNotificacionesDeLaFamilia('p1');

    // La más reciente primero: el feedback (06/12) antes que la tarea (05/12)
    expect(lista.map((n) => [n.tipo, n.detalle])).toEqual([
      ['feedback', 'Manos a la Obra'],
      ['tarea', 'El Espejo'],
    ]);
    expect(lista[0].destino).toEqual({ pathname: '/familia/tareas', params: { tareaId: 'b' } });
  });

  it('sin novedades devuelve una lista vacía', async () => {
    tablas({});
    expect(await obtenerNotificacionesDeLaFamilia('p1')).toEqual([]);
  });

  it('si falla la consulta, lanza un error legible', async () => {
    from.mockImplementation(() => consulta({ error: { message: 'caída' } }));
    await expect(obtenerNotificacionesDeLaFamilia('p1')).rejects.toThrow('No se pudieron cargar las notificaciones: caída');
  });
});

describe('Notificaciones de la terapeuta', () => {
  it('un mensaje sin leer lleva a la ficha del paciente y una entrega sin abrir, a Evidencias', async () => {
    tablas({
      mensajes: [{ terapeuta_id: 't1', paciente_id: 'p2', texto: 'Buenos días', fecha_envio: '2026-12-08T08:00:00Z' }],
      pacientes: [{ id: 'p2', nombre_nino: 'Paciente de prueba 2' }],
      tareas: [{ id: 'x', fecha_envio: '2026-12-07T18:00:00Z', pacientes: { nombre_nino: 'Paciente de prueba 1' }, modulos: { titulo: 'El Espejo' } }],
    });

    const lista = await obtenerNotificacionesDeLaTerapeuta('t1');

    expect(lista).toEqual([
      expect.objectContaining({
        tipo: 'mensaje',
        titulo: '1 mensaje nuevo · Paciente de prueba 2',
        detalle: 'Buenos días',
        destino: { pathname: '/terapeuta/pacientes', params: { paciente: 'p2' } },
      }),
      expect.objectContaining({
        tipo: 'entrega',
        titulo: 'Entrega nueva · Paciente de prueba 1',
        detalle: 'El Espejo',
        destino: { pathname: '/terapeuta/evidencias' },
      }),
    ]);
  });
});
