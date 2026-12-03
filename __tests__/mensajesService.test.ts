import {
  Mensaje,
  enviarMensaje,
  marcarComoLeidos,
  obtenerConversacionesDeLaFamilia,
  obtenerConversacionesDeLaTerapeuta,
  obtenerMensajes,
  obtenerNoLeidosDeLaFamilia,
  obtenerNoLeidosDeLaTerapeuta,
  suscribirseAMensajes,
  suscribirseANoLeidos,
  unirMensajes,
} from '../src/services/mensajesService';
import { supabase } from '../src/utils/supabase';

// UT 1095 · Servicio de mensajes. Supabase simulado: no se tocan datos reales.
jest.mock('../src/utils/supabase', () => ({
  supabase: { from: jest.fn(), channel: jest.fn(), removeChannel: jest.fn() },
}));

const from = supabase.from as jest.Mock;
const channel = supabase.channel as jest.Mock;
const removeChannel = supabase.removeChannel as jest.Mock;

const mensaje = (id: string, fecha: string, extra: Partial<Mensaje> = {}): Mensaje => ({
  id,
  terapeuta_id: 'terapeuta-1',
  paciente_id: 'paciente-1',
  enviado_por: 'paciente',
  texto: `Mensaje ${id}`,
  fecha_envio: fecha,
  leido: false,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  from.mockReset();
});

describe('Mensajes (UT 1095) - enviar', () => {
  const simularInsert = () => {
    const mockInsert = jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data: mensaje('nuevo', '2026-11-26T10:00:00Z'), error: null }),
      }),
    });
    from.mockReturnValue({ insert: mockInsert });
    return mockInsert;
  };

  it('guarda el mensaje de la familia sin espacios sobrantes, como no leído', async () => {
    const mockInsert = simularInsert();

    await enviarMensaje({ pacienteId: 'paciente-1', terapeutaId: 'terapeuta-1', autor: 'paciente', texto: '  ¿Podemos hacerlo por la tarde?  ' });

    expect(from).toHaveBeenCalledWith('mensajes');
    expect(mockInsert).toHaveBeenCalledWith({
      paciente_id: 'paciente-1',
      terapeuta_id: 'terapeuta-1',
      enviado_por: 'paciente',
      texto: '¿Podemos hacerlo por la tarde?',
      fecha_envio: expect.any(String),
      leido: false,
    });
  });

  it('no envía mensajes vacíos ni solo con espacios', async () => {
    const mockInsert = simularInsert();

    await expect(
      enviarMensaje({ pacienteId: 'paciente-1', terapeutaId: 'terapeuta-1', autor: 'terapeuta', texto: '   \n ' }),
    ).rejects.toThrow('Escribe un mensaje antes de enviarlo.');
    expect(mockInsert).not.toHaveBeenCalled();
  });
});

describe('Mensajes (UT 1095) - leer y tiempo real', () => {
  it('carga la conversación de un paciente con una terapeuta, del más antiguo al más reciente', async () => {
    const mockOrder = jest.fn().mockResolvedValue({ data: [], error: null });
    const eqTerapeuta = jest.fn().mockReturnValue({ order: mockOrder });
    const eqPaciente = jest.fn().mockReturnValue({ eq: eqTerapeuta });
    from.mockReturnValue({ select: jest.fn().mockReturnValue({ eq: eqPaciente }) });

    await obtenerMensajes('paciente-1', 'terapeuta-1');

    expect(eqPaciente).toHaveBeenCalledWith('paciente_id', 'paciente-1');
    expect(eqTerapeuta).toHaveBeenCalledWith('terapeuta_id', 'terapeuta-1');
    expect(mockOrder).toHaveBeenCalledWith('fecha_envio', { ascending: true });
  });

  it('en tiempo real solo avisa de los mensajes de esa conversación, y deja de escuchar al salir', () => {
    let alCambio: (cambio: { new: Mensaje }) => void = () => undefined;
    interface CanalSimulado {
      on: jest.Mock;
      subscribe: jest.Mock;
    }
    const canal: CanalSimulado = { on: jest.fn(), subscribe: jest.fn() };
    canal.on.mockImplementation((_tipo: string, _filtro: unknown, callback: (cambio: { new: Mensaje }) => void) => {
      alCambio = callback;
      return canal;
    });
    canal.subscribe.mockReturnValue(canal);
    channel.mockReturnValue(canal);
    const recibidos: Mensaje[] = [];

    const dejarDeEscuchar = suscribirseAMensajes('paciente-1', 'terapeuta-1', (m) => recibidos.push(m));
    alCambio({ new: mensaje('a', '2026-11-26T10:00:00Z') });
    alCambio({ new: mensaje('b', '2026-11-26T10:01:00Z', { terapeuta_id: 'otra-terapeuta' }) });
    dejarDeEscuchar();

    expect(canal.on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mensajes', filter: 'paciente_id=eq.paciente-1' },
      expect.any(Function),
    );
    expect(recibidos.map((m) => m.id)).toEqual(['a']);
    expect(removeChannel).toHaveBeenCalledWith(canal);
  });

  it('une mensajes sin repetir el propio (llega al enviarlo y por tiempo real) y los ordena por fecha', () => {
    const resultado = unirMensajes(
      [mensaje('b', '2026-11-26T10:05:00Z'), mensaje('a', '2026-11-26T10:00:00Z')],
      [mensaje('b', '2026-11-26T10:05:00Z'), mensaje('c', '2026-11-26T10:02:00Z')],
    );

    expect(resultado.map((m) => m.id)).toEqual(['a', 'c', 'b']);
  });
});

describe('Mensajes (UT 1095) - conversaciones', () => {
  it('la familia escribe a su terapeuta actual; las terapeutas anteriores quedan aparte', async () => {
    const pacientes = {
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: { terapeuta_asignado_id: 'actual' }, error: null }),
        }),
      }),
    };
    const mensajes = {
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({
          data: [{ terapeuta_id: 'anterior' }, { terapeuta_id: 'actual' }, { terapeuta_id: 'anterior' }],
          error: null,
        }),
      }),
    };
    const terapeutas = {
      select: jest.fn().mockReturnValue({
        in: jest.fn().mockResolvedValue({
          data: [
            { id: 'actual', nombre: 'Terapeuta actual' },
            { id: 'anterior', nombre: 'Terapeuta anterior' },
          ],
          error: null,
        }),
      }),
    };
    from.mockImplementation((tabla: string) => ({ pacientes, mensajes, terapeutas })[tabla]);

    const resultado = await obtenerConversacionesDeLaFamilia('paciente-1');

    expect(resultado).toEqual({
      actual: { terapeutaId: 'actual', nombre: 'Terapeuta actual' },
      anteriores: [{ terapeutaId: 'anterior', nombre: 'Terapeuta anterior' }],
    });
  });

  it('la terapeuta ve una conversación por paciente, con su último mensaje, las más recientes primero', async () => {
    const pacientes = {
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          order: jest.fn().mockResolvedValue({
            data: [
              { id: 'p1', nombre_nino: 'Niño 1', nombre_familia: 'Familia 1' },
              { id: 'p2', nombre_nino: 'Niño 2', nombre_familia: 'Familia 2' },
              { id: 'p3', nombre_nino: 'Niño 3', nombre_familia: 'Familia 3' },
            ],
            error: null,
          }),
        }),
      }),
    };
    const mensajes = {
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          order: jest.fn().mockResolvedValue({
            data: [
              mensaje('m3', '2026-11-26T12:00:00Z', { paciente_id: 'p2' }),
              mensaje('m2', '2026-11-26T11:00:00Z', { paciente_id: 'p1' }),
              mensaje('m1', '2026-11-26T09:00:00Z', { paciente_id: 'p2' }),
            ],
            error: null,
          }),
        }),
      }),
    };
    from.mockImplementation((tabla: string) => ({ pacientes, mensajes })[tabla]);

    const resultado = await obtenerConversacionesDeLaTerapeuta('terapeuta-1');

    expect(resultado.map((c) => [c.pacienteId, c.ultimoMensaje?.id ?? null])).toEqual([
      ['p2', 'm3'],
      ['p1', 'm2'],
      ['p3', null],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// UT 1139 · Mensajes sin leer
// ---------------------------------------------------------------------------------------------
// Consulta de Supabase simulada: cada método devuelve la misma cadena y, al esperarla, entrega el resultado
const consulta = (resultado: { data?: unknown; error?: { message: string } | null }) => {
  const cadena: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const metodo of ['select', 'update', 'eq']) cadena[metodo] = jest.fn(() => cadena);
  cadena.then = (alResolver: (r: unknown) => unknown) => Promise.resolve({ data: null, error: null, ...resultado }).then(alResolver);
  return cadena;
};

describe('Mensajes sin leer (UT 1139)', () => {
  it('la familia cuenta solo los mensajes sin leer de su terapeuta, agrupados por terapeuta', async () => {
    const cadena = consulta({ data: [{ terapeuta_id: 'actual' }, { terapeuta_id: 'actual' }, { terapeuta_id: 'anterior' }] });
    from.mockReturnValue(cadena);

    const conteo = await obtenerNoLeidosDeLaFamilia('paciente-1');

    expect(conteo).toEqual({ actual: 2, anterior: 1 });
    expect(from).toHaveBeenCalledWith('mensajes');
    expect(cadena.eq).toHaveBeenCalledWith('paciente_id', 'paciente-1');
    expect(cadena.eq).toHaveBeenCalledWith('enviado_por', 'terapeuta');
    expect(cadena.eq).toHaveBeenCalledWith('leido', false);
  });

  it('la terapeuta cuenta solo los mensajes sin leer que le escriben las familias, agrupados por paciente', async () => {
    const cadena = consulta({ data: [{ paciente_id: 'p1' }, { paciente_id: 'p1' }, { paciente_id: 'p2' }] });
    from.mockReturnValue(cadena);

    const conteo = await obtenerNoLeidosDeLaTerapeuta('terapeuta-1');

    expect(conteo).toEqual({ p1: 2, p2: 1 });
    expect(cadena.eq).toHaveBeenCalledWith('terapeuta_id', 'terapeuta-1');
    expect(cadena.eq).toHaveBeenCalledWith('enviado_por', 'paciente');
    expect(cadena.eq).toHaveBeenCalledWith('leido', false);
  });

  it('sin mensajes sin leer, el conteo está vacío', async () => {
    from.mockReturnValue(consulta({ data: [] }));
    expect(await obtenerNoLeidosDeLaFamilia('paciente-1')).toEqual({});
  });

  it('una terapeuta que abre el chat marca como leídos solo los mensajes de la familia de esa conversación', async () => {
    const cadena = consulta({});
    from.mockReturnValue(cadena);

    await marcarComoLeidos('paciente-1', 'terapeuta-1', 'terapeuta');

    expect(cadena.update).toHaveBeenCalledWith({ leido: true });
    expect(cadena.eq).toHaveBeenCalledWith('paciente_id', 'paciente-1');
    expect(cadena.eq).toHaveBeenCalledWith('terapeuta_id', 'terapeuta-1');
    expect(cadena.eq).toHaveBeenCalledWith('enviado_por', 'paciente');
    expect(cadena.eq).toHaveBeenCalledWith('leido', false);
  });

  it('una familia que abre el chat marca como leídos los mensajes de la terapeuta', async () => {
    const cadena = consulta({});
    from.mockReturnValue(cadena);

    await marcarComoLeidos('paciente-1', 'terapeuta-1', 'paciente');

    expect(cadena.eq).toHaveBeenCalledWith('enviado_por', 'terapeuta');
  });

  it('si falla al marcar, lo dice', async () => {
    from.mockReturnValue(consulta({ error: { message: 'sin permiso' } }));
    await expect(marcarComoLeidos('paciente-1', 'terapeuta-1', 'paciente')).rejects.toThrow('sin permiso');
  });

  it('al marcar como leídos se avisa a quien escucha los indicadores, sin esperar al tiempo real', async () => {
    channel.mockReturnValue({ on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() });
    const alCambiar = jest.fn();
    const dejarDeEscuchar = suscribirseANoLeidos('paciente_id', 'paciente-1', alCambiar);
    from.mockReturnValue(consulta({}));

    await marcarComoLeidos('paciente-1', 'terapeuta-1', 'paciente');
    expect(alCambiar).toHaveBeenCalledTimes(1);

    dejarDeEscuchar();
    await marcarComoLeidos('paciente-1', 'terapeuta-1', 'paciente');
    expect(alCambiar).toHaveBeenCalledTimes(1);
  });

  it('escucha en tiempo real los cambios de mensajes de su paciente (nuevos o leídos) y deja de escuchar al salir', () => {
    const on = jest.fn().mockReturnThis();
    const canalFalso = { on, subscribe: jest.fn().mockReturnThis() };
    channel.mockReturnValue(canalFalso);
    const alCambiar = jest.fn();

    const dejarDeEscuchar = suscribirseANoLeidos('terapeuta_id', 'terapeuta-1', alCambiar);

    expect(on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mensajes', filter: 'terapeuta_id=eq.terapeuta-1' },
      expect.any(Function),
    );
    on.mock.calls[0][2]();
    expect(alCambiar).toHaveBeenCalledTimes(1);

    dejarDeEscuchar();
    expect(removeChannel).toHaveBeenCalledWith(canalFalso);
  });
});
