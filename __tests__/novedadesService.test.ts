import {
  contarEntregasNuevasDeLaTerapeuta,
  contarNovedadesDeLaFamilia,
  marcarEntregaVistaPorLaTerapeuta,
  marcarPracticaVistaPorLaFamilia,
  suscribirseANovedades,
} from '../src/services/novedadesService';
import { esFeedbackNuevo, esTareaNueva, tieneNovedad } from '../src/services/panelFamiliaService';
import { supabase } from '../src/utils/supabase';

// UT 1139 · Novedades de tareas y feedbacks. Supabase simulado: no se tocan datos reales.
jest.mock('../src/utils/supabase', () => ({
  supabase: { from: jest.fn(), channel: jest.fn(), removeChannel: jest.fn() },
}));

const from = supabase.from as jest.Mock;
const channel = supabase.channel as jest.Mock;
const removeChannel = supabase.removeChannel as jest.Mock;

// Consulta de Supabase simulada: cada método devuelve la misma cadena y, al esperarla, entrega el resultado
const consulta = (resultado: { data?: unknown; error?: { message: string } | null }) => {
  const cadena: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const metodo of ['select', 'update', 'eq', 'is']) cadena[metodo] = jest.fn(() => cadena);
  cadena.then = (alResolver: (r: unknown) => unknown) =>
    Promise.resolve({ data: null, error: null, ...resultado }).then(alResolver);
  return cadena;
};

beforeEach(() => {
  jest.clearAllMocks();
  from.mockReset();
});

const FEEDBACK = { enviado_en: '2026-11-10T10:00:00Z', fecha_evaluacion: '2026-11-10T10:00:00Z' };

describe('Qué cuenta como novedad para la familia', () => {
  it('una tarea sin abrir es nueva; abierta, ya no', () => {
    expect(esTareaNueva({ estado: 'pendientes', visto_por_familia_en: null })).toBe(true);
    expect(esTareaNueva({ estado: 'pendientes', visto_por_familia_en: '2026-11-09T10:00:00Z' })).toBe(false);
  });

  it('una práctica enviada no es una tarea nueva aunque no se hubiera registrado el «visto»', () => {
    expect(esTareaNueva({ estado: 'completada', visto_por_familia_en: null })).toBe(false);
  });

  it('un feedback enviado después de la última vez que la familia abrió la práctica es nuevo', () => {
    const practica = { estado: 'evaluada', visto_por_familia_en: '2026-11-09T10:00:00Z', feedback: FEEDBACK };
    expect(esFeedbackNuevo(practica)).toBe(true);
    expect(tieneNovedad(practica)).toBe(true);
  });

  it('un feedback anterior a la última apertura ya está visto', () => {
    expect(esFeedbackNuevo({ estado: 'evaluada', visto_por_familia_en: '2026-11-11T10:00:00Z', feedback: FEEDBACK })).toBe(
      false,
    );
  });

  it('si el feedback se vuelve a enviar (nueva grabación) después de verlo, vuelve a ser nuevo', () => {
    const regrabado = { ...FEEDBACK, enviado_en: '2026-11-12T08:00:00Z' };
    expect(esFeedbackNuevo({ estado: 'evaluada', visto_por_familia_en: '2026-11-11T10:00:00Z', feedback: regrabado })).toBe(
      true,
    );
  });

  it('un borrador de feedback (práctica todavía «Enviada») nunca es una novedad', () => {
    expect(esFeedbackNuevo({ estado: 'completada', visto_por_familia_en: null, feedback: FEEDBACK })).toBe(false);
  });

  it('una práctica «Con feedback» que la familia nunca ha abierto tiene feedback nuevo', () => {
    expect(esFeedbackNuevo({ estado: 'evaluada', visto_por_familia_en: null, feedback: FEEDBACK })).toBe(true);
  });

  it('sin feedback no hay feedback nuevo', () => {
    expect(esFeedbackNuevo({ estado: 'evaluada', visto_por_familia_en: null, feedback: null })).toBe(false);
  });
});

describe('Contar novedades', () => {
  it('la familia cuenta las tareas sin abrir y los feedbacks sin ver, una vez por práctica', async () => {
    const cadena = consulta({
      data: [
        { estado: 'pendientes', visto_por_familia_en: null, feedbacks: null }, // tarea nueva
        { estado: 'pendientes', visto_por_familia_en: '2026-11-09T10:00:00Z', feedbacks: null }, // ya vista
        { estado: 'evaluada', visto_por_familia_en: '2026-11-09T10:00:00Z', feedbacks: FEEDBACK }, // feedback nuevo
        { estado: 'evaluada', visto_por_familia_en: '2026-11-11T10:00:00Z', feedbacks: [FEEDBACK] }, // feedback ya visto
        { estado: 'completada', visto_por_familia_en: null, feedbacks: FEEDBACK }, // borrador: no cuenta
      ],
    });
    from.mockReturnValue(cadena);

    expect(await contarNovedadesDeLaFamilia('paciente-1')).toBe(2);
    expect(from).toHaveBeenCalledWith('tareas');
    expect(cadena.eq).toHaveBeenCalledWith('paciente_id', 'paciente-1');
  });

  it('sin prácticas no hay novedades', async () => {
    from.mockReturnValue(consulta({ data: [] }));
    expect(await contarNovedadesDeLaFamilia('paciente-1')).toBe(0);
  });

  it('un error al contar se propaga con un mensaje claro', async () => {
    from.mockReturnValue(consulta({ error: { message: 'column tareas.visto_por_familia_en does not exist' } }));
    await expect(contarNovedadesDeLaFamilia('paciente-1')).rejects.toThrow('Error al contar las novedades');
  });

  it('la terapeuta cuenta solo las prácticas enviadas que todavía no ha abierto', async () => {
    const cadena = consulta({ data: [{ id: 'a' }, { id: 'b' }] });
    from.mockReturnValue(cadena);

    expect(await contarEntregasNuevasDeLaTerapeuta('terapeuta-1')).toBe(2);
    expect(cadena.eq).toHaveBeenCalledWith('terapeuta_id', 'terapeuta-1');
    expect(cadena.eq).toHaveBeenCalledWith('estado', 'completada');
    expect(cadena.is).toHaveBeenCalledWith('visto_por_terapeuta_en', null);
  });
});

describe('Marcar como visto', () => {
  it('la familia que abre una práctica guarda la fecha y hora en visto_por_familia_en', async () => {
    const cadena = consulta({});
    from.mockReturnValue(cadena);

    const vistoEn = await marcarPracticaVistaPorLaFamilia('practica-1');

    expect(from).toHaveBeenCalledWith('tareas');
    expect(cadena.update).toHaveBeenCalledWith({ visto_por_familia_en: vistoEn });
    expect(cadena.eq).toHaveBeenCalledWith('id', 'practica-1');
    expect(Number.isNaN(Date.parse(vistoEn))).toBe(false);
  });

  it('la terapeuta que abre una entrega guarda la fecha y hora en visto_por_terapeuta_en', async () => {
    const cadena = consulta({});
    from.mockReturnValue(cadena);

    const vistoEn = await marcarEntregaVistaPorLaTerapeuta('practica-1');

    expect(cadena.update).toHaveBeenCalledWith({ visto_por_terapeuta_en: vistoEn });
    expect(cadena.eq).toHaveBeenCalledWith('id', 'practica-1');
  });

  it('si no se puede guardar, falla con un mensaje claro y no avisa a las pantallas', async () => {
    from.mockReturnValue(consulta({ error: { message: 'permission denied' } }));
    const alCambiar = jest.fn();
    channel.mockReturnValue({ on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() });
    suscribirseANovedades('paciente_id', 'paciente-1', alCambiar);

    await expect(marcarPracticaVistaPorLaFamilia('practica-1')).rejects.toThrow('No se pudo marcar la práctica como vista');
    expect(alCambiar).not.toHaveBeenCalled();
  });

  it('al marcar como visto se avisa a las pantallas abiertas sin esperar al tiempo real', async () => {
    from.mockReturnValue(consulta({}));
    channel.mockReturnValue({ on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() });
    const alCambiar = jest.fn();
    const dejarDeEscuchar = suscribirseANovedades('paciente_id', 'paciente-1', alCambiar);

    await marcarPracticaVistaPorLaFamilia('practica-1');
    expect(alCambiar).toHaveBeenCalledTimes(1);

    dejarDeEscuchar();
    await marcarPracticaVistaPorLaFamilia('practica-1');
    expect(alCambiar).toHaveBeenCalledTimes(1);
  });
});

describe('Tiempo real', () => {
  it('escucha los cambios de las prácticas filtrando por el paciente o por la terapeuta, y deja de escuchar al salir', () => {
    const canal = { on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() };
    channel.mockReturnValue(canal);
    const alCambiar = jest.fn();

    const dejarDeEscuchar = suscribirseANovedades('terapeuta_id', 'terapeuta-1', alCambiar);

    expect(canal.on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tareas', filter: 'terapeuta_id=eq.terapeuta-1' },
      expect.any(Function),
    );
    // Un cambio en la base de datos recalcula los indicadores
    canal.on.mock.calls[0][2]();
    expect(alCambiar).toHaveBeenCalledTimes(1);

    dejarDeEscuchar();
    expect(removeChannel).toHaveBeenCalledWith(canal);
  });
});
