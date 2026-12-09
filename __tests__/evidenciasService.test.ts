import { supabase } from '../src/utils/supabase';
import {
  Evidencia,
  filtrarEvidencias,
  obtenerBandejaEvidencias,
  puntosDe,
  textoDelFeedback,
} from '../src/services/evidenciasService';

// Nueva interfaz · «Corregir prácticas»: datos de la bandeja de evidencias. Base de datos simulada, datos inventados.
jest.mock('../src/utils/supabase', () => ({ supabase: { from: jest.fn() } }));
const from = supabase.from as jest.Mock;

// Cadena de la bandeja: select -> eq('terapeuta_id') -> in('estado') -> order('fecha_envio')
// y de la numeración: select -> in('paciente_id') -> order('fecha_asignacion') -> order('id')
const simular = (bandeja: unknown[], todas: unknown[]) => {
  const llamadas = { eq: jest.fn(), inEstado: jest.fn(), inPacientes: jest.fn() };
  from
    .mockReturnValueOnce({
      select: () => ({
        eq: (...a: unknown[]) => {
          llamadas.eq(...a);
          return {
            in: (...b: unknown[]) => {
              llamadas.inEstado(...b);
              return { order: async () => ({ data: bandeja, error: null }) };
            },
          };
        },
      }),
    })
    .mockReturnValueOnce({
      select: () => ({
        in: (...a: unknown[]) => {
          llamadas.inPacientes(...a);
          return { order: () => ({ order: async () => ({ data: todas, error: null }) }) };
        },
      }),
    });
  return llamadas;
};

const fila = (extra: Record<string, unknown>) => ({
  id: 't',
  estado: 'completada',
  paciente_id: 'p1',
  titulo: null,
  instrucciones: null,
  comentario_familia: null,
  video_url: 'tarea_t.mp4',
  fecha_envio: '2026-12-01T10:00:00Z',
  visto_por_terapeuta_en: null,
  pacientes: { nombre_nino: 'Niño 1', identificador: '59321538' },
  modulos: { titulo: 'El Espejo' },
  feedbacks: null,
  ...extra,
});

beforeEach(() => from.mockReset());

describe('Corregir prácticas · bandeja de evidencias', () => {
  it('trae las prácticas enviadas (por revisar y revisadas) de la terapeuta y las numera por niño', async () => {
    const llamadas = simular(
      [
        fila({ id: 't3', titulo: '  Imito gestos ', comentario_familia: 'Le ha costado al principio' }),
        fila({ id: 't1', estado: 'evaluada', visto_por_terapeuta_en: '2026-11-20T10:00:00Z' }),
        fila({ id: 'x1', paciente_id: 'p2', pacientes: [{ nombre_nino: 'Niño 2', identificador: null }], modulos: null }),
      ],
      [
        { id: 't1', paciente_id: 'p1' },
        { id: 'x1', paciente_id: 'p2' },
        { id: 't2', paciente_id: 'p1' }, // pendiente: también cuenta para el número
        { id: 't3', paciente_id: 'p1' },
      ],
    );

    const lista = await obtenerBandejaEvidencias('terapeuta-1');

    expect(llamadas.eq).toHaveBeenCalledWith('terapeuta_id', 'terapeuta-1');
    expect(llamadas.inEstado).toHaveBeenCalledWith('estado', ['completada', 'evaluada']);
    expect(llamadas.inPacientes).toHaveBeenCalledWith('paciente_id', ['p1', 'p2']);

    const [t3, t1, x1] = lista;
    // Con título propio se usa ese; si no, el nombre del módulo
    expect(t3).toMatchObject({ estado: 'por-revisar', numero: 3, titulo: 'Imito gestos', nueva: true, comentarioFamilia: 'Le ha costado al principio' });
    expect(t1).toMatchObject({ estado: 'revisada', numero: 1, titulo: 'El Espejo', nueva: false, identificador: '59321538' });
    expect(x1).toMatchObject({ numero: 1, nino: 'Niño 2', modulo: 'Práctica', titulo: 'Práctica', identificador: '' });
  });

  it('lee el resumen de la IA aunque venga guardado como texto', async () => {
    const resumen = { punto_fuerte: 'Atiende', a_mejorar: 'Esperar', foco_semana: 'Pausas' };
    simular(
      [
        fila({
          feedbacks: [
            {
              id: 'f1',
              audio_url: 'f1.m4a',
              transcripcion: 'Muy bien',
              resumen_estructurado: JSON.stringify(JSON.stringify(resumen)),
              resumen_aprobado: true,
              resumen_escrito: null,
              enviado_en: null,
            },
          ],
        }),
      ],
      [{ id: 't', paciente_id: 'p1' }],
    );

    const [e] = await obtenerBandejaEvidencias('terapeuta-1');
    expect(e.feedback).toMatchObject({ id: 'f1', resumen, resumenAprobado: true, transcripcion: 'Muy bien' });
  });

  it('sin prácticas enviadas no pide la numeración', async () => {
    simular([], []);
    expect(await obtenerBandejaEvidencias('terapeuta-1')).toEqual([]);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('busca por identificador (con o sin «#»), nombre, título o módulo, sin mayúsculas ni tildes', () => {
    const base = { nino: 'Niño 1', identificador: '59321538', titulo: 'Imito gestos', modulo: 'El Espejo' } as Evidencia;
    const otra = { nino: 'Lucas', identificador: '76366061', titulo: 'Reloj', modulo: 'El Reloj de la Calma' } as Evidencia;
    const lista = [base, otra];
    expect(filtrarEvidencias(lista, '#5932')).toEqual([base]);
    expect(filtrarEvidencias(lista, 'NINO')).toEqual([base]);
    expect(filtrarEvidencias(lista, 'calma')).toEqual([otra]);
    expect(filtrarEvidencias(lista, 'gestos')).toEqual([base]);
    expect(filtrarEvidencias(lista, '  ')).toEqual(lista);
  });

  it('texto del feedback que ve la familia y puntos del resumen', () => {
    const f = { id: 'f', audioUrl: null, resumen: null, enviadoEn: null };
    expect(textoDelFeedback({ ...f, transcripcion: 'Transcrito', resumenAprobado: true, resumenEscrito: null })).toBe('Transcrito');
    expect(textoDelFeedback({ ...f, transcripcion: null, resumenAprobado: false, resumenEscrito: 'Escrito' })).toBe('Escrito');
    expect(textoDelFeedback(null)).toBeNull();
    expect(puntosDe('- Uno\n\n• Dos\nTres')).toEqual(['Uno', 'Dos', 'Tres']);
  });
});
