// UT 1402 — Enlazar el resumen con la nota de voz.
// La función de IA guarda, además de los tres textos del resumen, cada frase con el segundo de la nota de voz
// en que la terapeuta lo dijo: resumen_estructurado.frases = { punto_fuerte: [{ texto, segundo }], … }.
// Los resúmenes anteriores no tienen «frases»: se muestran como siempre, sin momentos.

export type ClaveApartado = 'punto_fuerte' | 'a_mejorar' | 'foco_semana';
export type Frase = { texto: string; segundo: number | null };
export type FrasesPorApartado = Record<ClaveApartado, Frase[]>;

export const CLAVES_APARTADOS: ClaveApartado[] = ['punto_fuerte', 'a_mejorar', 'foco_semana'];

const esFrase = (valor: unknown): valor is Frase => {
  const f = valor as Frase | null;
  return (
    !!f &&
    typeof f.texto === 'string' &&
    f.texto.trim() !== '' &&
    (f.segundo === null || (typeof f.segundo === 'number' && Number.isFinite(f.segundo) && f.segundo >= 0))
  );
};

// Las frases guardadas, si son válidas y al menos una tiene momento; si no, null (resumen sin momentos)
export const frasesDelResumen = (resumen: unknown): FrasesPorApartado | null => {
  let r: unknown = resumen;
  try {
    while (typeof r === 'string') r = JSON.parse(r);
  } catch {
    return null;
  }
  const frases = (r as { frases?: unknown } | null)?.frases as Record<string, unknown> | undefined;
  if (!frases || typeof frases !== 'object') return null;
  const resultado = {} as FrasesPorApartado;
  for (const clave of CLAVES_APARTADOS) {
    const lista = frases[clave];
    resultado[clave] = Array.isArray(lista) ? lista.filter(esFrase).map((f) => ({ texto: f.texto, segundo: f.segundo })) : [];
  }
  const conMomento = CLAVES_APARTADOS.some((c) => resultado[c].some((f) => f.segundo !== null));
  return conMomento ? resultado : null;
};

// «0:42»
export const formatearMomento = (segundo: number) => {
  const total = Math.max(0, Math.floor(segundo));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const textoDeFrases = (frases: Frase[]) =>
  frases
    .map((f) => f.texto.trim())
    .filter(Boolean)
    .join(' ');

// Al aprobar: el resumen corregido por la terapeuta. Cada frase conserva su momento aunque se haya cambiado
// el texto; las frases que ha dejado vacías se quitan. El texto de cada apartado se rehace con las frases,
// para que las pantallas que no conocen los momentos sigan mostrando lo mismo.
export const resumenParaGuardar = <T extends Record<ClaveApartado, string>>(
  resumen: T,
  frases: FrasesPorApartado | null,
): T & { frases?: FrasesPorApartado } => {
  if (!frases) return resumen;
  const limpias = {} as FrasesPorApartado;
  const textos = { ...resumen };
  for (const clave of CLAVES_APARTADOS) {
    limpias[clave] = frases[clave].map((f) => ({ ...f, texto: f.texto.trim() })).filter((f) => f.texto);
    if (frases[clave].length) (textos as Record<ClaveApartado, string>)[clave] = textoDeFrases(limpias[clave]);
  }
  return { ...textos, frases: limpias };
};
