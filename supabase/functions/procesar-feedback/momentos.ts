// UT 1402 — Enlazar el resumen con la nota de voz.
// Lógica pura (sin imports) para que la usen la Edge Function y las pruebas de Jest:
//   1. sacar los tiempos de cada palabra de la respuesta de Gemini (transcripción con marcas de tiempo),
//   2. agruparlas en fragmentos (frases) con el segundo en que empiezan,
//   3. pasar a cada frase del resumen el segundo del fragmento del que sale.

export type Palabra = { texto: string; inicio: number; fin: number };
export type Fragmento = { segundo: number; texto: string };
export type Frase = { texto: string; segundo: number | null };
export type ClaveApartado = "punto_fuerte" | "a_mejorar" | "foco_semana";
export type FrasesPorApartado = Record<ClaveApartado, Frase[]>;

export const CLAVES_APARTADOS: ClaveApartado[] = ["punto_fuerte", "a_mejorar", "foco_semana"];

// «0.100s», «12s», 12.5 o { seconds: "12", nanos: 500000000 } → segundos (number); si no se entiende, null
export function aSegundos(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) && valor >= 0 ? valor : null;
  if (typeof valor === "string") {
    const numero = parseFloat(valor.trim().replace(/s$/, ""));
    return Number.isFinite(numero) && numero >= 0 ? numero : null;
  }
  if (valor && typeof valor === "object") {
    const { seconds, nanos } = valor as { seconds?: unknown; nanos?: unknown };
    const s = Number(seconds ?? 0);
    const n = Number(nanos ?? 0);
    if (Number.isFinite(s) && Number.isFinite(n)) return s + n / 1e9;
  }
  return null;
}

// Recorre toda la respuesta y recoge las anotaciones «word_info» (no dependemos de la ruta exacta:
// según la documentación están en steps[].content[].annotations)
export function extraerPalabras(respuesta: unknown): Palabra[] {
  const palabras: Palabra[] = [];
  const visitar = (nodo: unknown) => {
    if (Array.isArray(nodo)) {
      nodo.forEach(visitar);
      return;
    }
    if (!nodo || typeof nodo !== "object") return;
    const objeto = nodo as Record<string, unknown>;
    if (objeto.type === "word_info" && typeof objeto.text === "string") {
      const inicio = aSegundos(objeto.start_offset ?? objeto.startOffset);
      const fin = aSegundos(objeto.end_offset ?? objeto.endOffset);
      if (inicio !== null) palabras.push({ texto: objeto.text, inicio, fin: fin ?? inicio });
      return;
    }
    Object.values(objeto).forEach(visitar);
  };
  visitar(respuesta);
  return palabras.sort((a, b) => a.inicio - b.inicio);
}

// Una frase termina en «.», «?», «!» o «…», en una pausa larga o cuando ya es muy larga
const PAUSA_LARGA = 1.2; // segundos
const MAX_PALABRAS = 30;

export function agruparEnFragmentos(palabras: Palabra[]): Fragmento[] {
  const fragmentos: Fragmento[] = [];
  let actual: Palabra[] = [];
  const cerrar = () => {
    if (actual.length) {
      fragmentos.push({
        segundo: Math.floor(actual[0].inicio),
        texto: actual.map((p) => p.texto.trim()).filter(Boolean).join(" "),
      });
    }
    actual = [];
  };
  palabras.forEach((palabra, i) => {
    actual.push(palabra);
    const siguiente = palabras[i + 1];
    const finDeFrase = /[.?!…]["»”']?$/.test(palabra.texto.trim());
    const pausa = siguiente ? siguiente.inicio - palabra.fin >= PAUSA_LARGA : true;
    if (finDeFrase || pausa || actual.length >= MAX_PALABRAS) cerrar();
  });
  cerrar();
  return fragmentos.filter((f) => f.texto);
}

export const formatearMomento = (segundo: number) => {
  const total = Math.max(0, Math.floor(segundo));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

// Lo que lee la IA del resumen: cada fragmento con su número y su minuto, «[3 · 0:12] texto»
export const transcripcionConMarcas = (fragmentos: Fragmento[]) =>
  fragmentos.map((f, i) => `[${i + 1} · ${formatearMomento(f.segundo)}] ${f.texto}`).join("\n");

// La IA devuelve, por apartado, frases con el número del fragmento del que salen.
// Aquí se cambia ese número por el segundo real; un número que no existe se queda sin momento.
export function frasesConSegundo(
  bruto: unknown,
  fragmentos: Fragmento[],
  sinIndicaciones: string,
): FrasesPorApartado {
  const resultado = { punto_fuerte: [], a_mejorar: [], foco_semana: [] } as FrasesPorApartado;
  const objeto = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  for (const clave of CLAVES_APARTADOS) {
    const lista = Array.isArray(objeto[clave]) ? (objeto[clave] as unknown[]) : [];
    for (const elemento of lista) {
      const { texto, fragmento } = (elemento ?? {}) as { texto?: unknown; fragmento?: unknown };
      if (typeof texto !== "string" || !texto.trim() || texto.trim() === sinIndicaciones) continue;
      const indice = Number(fragmento) - 1;
      const origen = Number.isInteger(indice) ? fragmentos[indice] : undefined;
      resultado[clave].push({ texto: texto.trim(), segundo: origen ? origen.segundo : null });
    }
  }
  return resultado;
}

// El texto de cada apartado se sigue guardando como antes (las frases unidas), así las pantallas
// que no conocen los momentos siguen funcionando igual
export function resumenDesdeFrases(frases: FrasesPorApartado, sinIndicaciones: string) {
  const texto = (clave: ClaveApartado) => frases[clave].map((f) => f.texto).join(" ") || sinIndicaciones;
  return {
    punto_fuerte: texto("punto_fuerte"),
    a_mejorar: texto("a_mejorar"),
    foco_semana: texto("foco_semana"),
    frases,
  };
}
