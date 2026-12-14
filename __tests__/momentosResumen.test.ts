// UT 1402 — Enlazar el resumen con la nota de voz: tiempos de las palabras → fragmentos → frases con su segundo
import {
  aSegundos,
  agruparEnFragmentos,
  extraerPalabras,
  frasesConSegundo,
  resumenDesdeFrases,
  transcripcionConMarcas,
} from '../supabase/functions/procesar-feedback/momentos';
import { formatearMomento, frasesDelResumen, resumenParaGuardar } from '../src/services/momentosResumen';

const SIN = 'Sin indicaciones';
const palabra = (text: string, inicio: number, fin = inicio + 0.3) => ({
  type: 'word_info',
  text,
  start_offset: `${inicio}s`,
  end_offset: `${fin}s`,
});

describe('Función procesar-feedback · momentos (UT 1402)', () => {
  it('entiende los tiempos en los formatos que puede dar Gemini', () => {
    expect(aSegundos('0.100s')).toBeCloseTo(0.1);
    expect(aSegundos('42s')).toBe(42);
    expect(aSegundos(12.5)).toBe(12.5);
    expect(aSegundos({ seconds: '61', nanos: 500000000 })).toBeCloseTo(61.5);
    expect(aSegundos('nada')).toBeNull();
    expect(aSegundos(-3)).toBeNull();
  });

  it('saca las palabras de las anotaciones «word_info» de la respuesta, en orden', () => {
    const respuesta = {
      status: 'completed',
      steps: [
        {
          type: 'model_output',
          content: [{ type: 'text', text: 'Hola familia', annotations: [palabra('familia', 0.5), palabra('Hola', 0.1)] }],
        },
      ],
    };
    expect(extraerPalabras(respuesta)).toEqual([
      { texto: 'Hola', inicio: 0.1, fin: 0.4 },
      { texto: 'familia', inicio: 0.5, fin: 0.8 },
    ]);
    expect(extraerPalabras({ output_text: 'sin tiempos' })).toEqual([]);
  });

  it('agrupa las palabras en frases: por el punto final y por una pausa larga', () => {
    const palabras = extraerPalabras([
      palabra('Muy', 0.2),
      palabra('bien.', 0.6),
      palabra('Ha', 1.4),
      palabra('señalado', 1.8),
      // pausa de más de un segundo: empieza otro fragmento aunque no haya punto
      palabra('Esta', 42.3),
      palabra('semana', 42.7),
      palabra('practica', 43.1),
    ]);
    expect(agruparEnFragmentos(palabras)).toEqual([
      { segundo: 0, texto: 'Muy bien.' },
      { segundo: 1, texto: 'Ha señalado' },
      { segundo: 42, texto: 'Esta semana practica' },
    ]);
  });

  it('la IA lee la transcripción con cada fragmento numerado y con su minuto', () => {
    expect(transcripcionConMarcas([{ segundo: 3, texto: 'Hola.' }, { segundo: 75, texto: 'Adiós.' }])).toBe(
      '[1 · 0:03] Hola.\n[2 · 1:15] Adiós.',
    );
  });

  it('cada frase del resumen recibe el segundo del fragmento que indica la IA; si no existe, queda sin momento', () => {
    const fragmentos = [
      { segundo: 2, texto: 'Has señalado el pompero.' },
      { segundo: 42, texto: 'Espera a que te mire.' },
    ];
    const bruto = {
      punto_fuerte: [{ texto: 'Señala antes de coger.', fragmento: 1 }],
      a_mejorar: [{ texto: 'Esperar a que mire.', fragmento: 2 }, { texto: 'Algo más.', fragmento: 9 }],
      foco_semana: [{ texto: SIN, fragmento: 1 }],
    };
    const frases = frasesConSegundo(bruto, fragmentos, SIN);
    expect(frases).toEqual({
      punto_fuerte: [{ texto: 'Señala antes de coger.', segundo: 2 }],
      a_mejorar: [
        { texto: 'Esperar a que mire.', segundo: 42 },
        { texto: 'Algo más.', segundo: null },
      ],
      foco_semana: [],
    });
    // Los textos de siempre se mantienen (las demás pantallas los siguen leyendo)
    expect(resumenDesdeFrases(frases, SIN)).toEqual({
      punto_fuerte: 'Señala antes de coger.',
      a_mejorar: 'Esperar a que mire. Algo más.',
      foco_semana: SIN,
      frases,
    });
  });
});

describe('App · frases del resumen con su momento (UT 1402)', () => {
  const resumen = {
    punto_fuerte: 'Señala antes de coger.',
    a_mejorar: 'Esperar a que mire.',
    foco_semana: SIN,
    frases: {
      punto_fuerte: [{ texto: 'Señala antes de coger.', segundo: 2 }],
      a_mejorar: [{ texto: 'Esperar a que mire.', segundo: 42 }],
      foco_semana: [],
    },
  };

  it('lee las frases guardadas (también si el resumen llega como texto JSON)', () => {
    expect(frasesDelResumen(resumen)?.a_mejorar).toEqual([{ texto: 'Esperar a que mire.', segundo: 42 }]);
    expect(frasesDelResumen(JSON.stringify(resumen))?.punto_fuerte[0].segundo).toBe(2);
  });

  it('un resumen anterior a la UT 1402, o sin ningún momento, se trata como siempre', () => {
    expect(frasesDelResumen({ punto_fuerte: 'a', a_mejorar: 'b', foco_semana: 'c' })).toBeNull();
    expect(frasesDelResumen({ frases: { punto_fuerte: [{ texto: 'a', segundo: null }] } })).toBeNull();
    expect(frasesDelResumen(null)).toBeNull();
  });

  it('formatea el momento como minuto:segundo', () => {
    expect(formatearMomento(42)).toBe('0:42');
    expect(formatearMomento(75.9)).toBe('1:15');
  });

  it('al aprobar, la frase corregida conserva su minuto, las vacías se quitan y el texto se rehace', () => {
    const frases = {
      punto_fuerte: [{ texto: ' Señala el pompero antes de cogerlo. ', segundo: 2 }],
      a_mejorar: [
        { texto: 'Esperar a que mire.', segundo: 42 },
        { texto: '   ', segundo: 50 },
      ],
      foco_semana: [],
    };
    const textos = { punto_fuerte: 'viejo', a_mejorar: 'viejo', foco_semana: SIN };
    expect(resumenParaGuardar(textos, frases)).toEqual({
      punto_fuerte: 'Señala el pompero antes de cogerlo.',
      a_mejorar: 'Esperar a que mire.',
      foco_semana: SIN,
      frases: {
        punto_fuerte: [{ texto: 'Señala el pompero antes de cogerlo.', segundo: 2 }],
        a_mejorar: [{ texto: 'Esperar a que mire.', segundo: 42 }],
        foco_semana: [],
      },
    });
    // Sin frases (resumen antiguo) se guarda tal cual
    expect(resumenParaGuardar(textos, null)).toBe(textos);
  });
});
