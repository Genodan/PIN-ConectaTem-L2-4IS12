import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { colores, textos } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';
import { PATRONES_VECTOR } from './BloquesInicioFamilia';
import { ESTILO_ESTADO, TonoEstado } from './DetallePractica';
import { PracticaFamilia, esFeedbackNuevo, esTareaNueva, tieneNovedad, textoEstado } from '../../services/panelFamiliaService';
import { fechaCortaTarea, patronDeModuloOAzar } from '../../services/inicioFamiliaService';
import { esUltimoDiaDePlazo, estaTareaVencida, formatearFechaLimite } from '../../services/plazoTareaService';

// Nueva interfaz (KAIRÓS) · Lista de «Mis tareas» de la familia. No hay pantalla en Figma: se compone con las
// mismas piezas que «Evidencias» (pestañas y tarjetas con el patrón del módulo) y que el inicio de la familia.

export type PestanaTareas = 'pendientes' | 'enviadas' | 'feedback' | 'historial';

// En qué pestaña va cada práctica (el historial las reúne todas)
export const pestanaDePractica = (t: PracticaFamilia): Exclude<PestanaTareas, 'historial'> =>
  t.estado === 'evaluada' ? 'feedback' : t.estado === 'completada' ? 'enviadas' : 'pendientes';

export const tonoDePractica = (t: PracticaFamilia): TonoEstado =>
  estaTareaVencida(t) ? 'vencida' : t.estado === 'completada' ? 'enviada' : t.estado === 'evaluada' ? 'feedback' : 'pendiente';

// ---- Pestañas «Pendientes · N», «Enviadas · N», «Con feedback · N» e «Historial» ----
const PESTANAS: { clave: PestanaTareas; texto: string }[] = [
  { clave: 'pendientes', texto: 'Pendientes' },
  { clave: 'enviadas', texto: 'Enviadas' },
  { clave: 'feedback', texto: 'Con feedback' },
  { clave: 'historial', texto: 'Historial' },
];

export const PestanasTareasFamilia = ({
  activa,
  cuentas,
  conNovedades,
  onCambiar,
}: {
  activa: PestanaTareas;
  cuentas: Record<Exclude<PestanaTareas, 'historial'>, number>;
  // UT 1139: pestañas con alguna tarea o feedback que la familia aún no ha abierto (llevan un punto naranja)
  conNovedades: Partial<Record<PestanaTareas, boolean>>;
  onCambiar: (p: PestanaTareas) => void;
}) => {
  const esMovil = useEsMovil();
  return (
    <View style={[estilos.pestanas, esMovil && estilos.pestanasMovil]} accessibilityRole="tablist">
      {PESTANAS.map(({ clave, texto }) => {
        const esActiva = clave === activa;
        const etiqueta = clave === 'historial' ? texto : `${texto} · ${cuentas[clave]}`;
        const novedad = !!conNovedades[clave];
        return (
          <Pressable
            key={clave}
            accessibilityRole="tab"
            accessibilityState={{ selected: esActiva }}
            accessibilityLabel={novedad ? `${etiqueta}, con novedades` : etiqueta}
            testID={`pestana-tareas-${clave}`}
            style={[estilos.pestana, esMovil && estilos.pestanaMovil, esActiva && estilos.pestanaActiva]}
            onPress={() => onCambiar(clave)}
          >
            <Text style={esActiva ? textos.cuerpoSemibold : textos.cuerpo}>{etiqueta}</Text>
            {novedad ? <View testID={`novedades-pestana-${clave}`} style={estilos.puntoNuevo} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
};

// ---- Pastilla de estado: los mismos colores que en la práctica abierta ----
const PastillaEstado = ({ tarea }: { tarea: PracticaFamilia }) => {
  const estilo = ESTILO_ESTADO[tonoDePractica(tarea)];
  const pendiente = tonoDePractica(tarea) === 'pendiente';
  return (
    <View style={[estilos.pastilla, { backgroundColor: pendiente ? colores.fondo : estilo.fondo }]}>
      <Text style={[estilos.textoPastilla, { color: estilo.texto }]}>
        {estaTareaVencida(tarea) ? 'Plazo vencido' : textoEstado(tarea.estado)}
      </Text>
    </View>
  );
};

// Aviso de novedad (UT 1139): punto naranja y texto, nunca solo color
const Novedad = ({ texto, testID }: { texto: string; testID?: string }) => (
  <View style={estilos.novedad} testID={testID}>
    <View style={estilos.puntoNuevo} />
    <Text style={textos.microSemibold}>{texto}</Text>
  </View>
);

// Patrón del módulo en un cuadrado (como en «Evidencias»)
const PatronModulo = ({ tarea, tam = 56 }: { tarea: PracticaFamilia; tam?: number }) => {
  const titulo = tarea.modulos?.titulo ?? '';
  const patron = patronDeModuloOAzar(tarea.modulos?.id ?? tarea.id, titulo);
  return (
    <View style={[estilos.indicador, { width: tam, height: tam }]}>
      <Image source={PATRONES_VECTOR[patron]} style={{ width: tam, height: tam }} contentFit="cover" />
    </View>
  );
};

// Fechas de la tarjeta: cuándo se asignó y, si la tiene, la fecha límite (o que ya ha vencido)
const textoFechas = (t: PracticaFamilia): { texto: string; aviso: 'vencida' | 'ultimo-dia' | null } => {
  const limite = formatearFechaLimite(t.fecha_limite);
  const asignada = t.fecha_asignacion ? `Asignada ${fechaCortaTarea(t.fecha_asignacion).replace(/,.*$/, '').toLowerCase()}` : null;
  if (estaTareaVencida(t) && limite) return { texto: `Plazo vencido el ${limite}`, aviso: 'vencida' };
  if (esUltimoDiaDePlazo(t) && limite) return { texto: `Último día para hacerla: hoy (${limite})`, aviso: 'ultimo-dia' };
  if (t.estado === 'completada' && t.fecha_envio) return { texto: `Enviada ${fechaCortaTarea(t.fecha_envio)}`, aviso: null };
  const partes = [asignada, limite && t.estado === 'pendientes' ? `Límite ${limite}` : null].filter(Boolean);
  return { texto: partes.join(' · '), aviso: null };
};

// ---- Tarjeta de una práctica de la lista. Al pulsarla se abre la práctica entera ----
export const TarjetaPracticaFamilia = ({
  tarea,
  numero,
  onPress,
}: {
  tarea: PracticaFamilia;
  numero: number;
  onPress: () => void;
}) => {
  const tituloModulo = tarea.modulos?.titulo || 'Módulo asignado';
  const tareaNueva = esTareaNueva(tarea);
  const feedbackNuevo = esFeedbackNuevo(tarea);
  const ultimoDia = esUltimoDiaDePlazo(tarea);
  const { texto: fechas, aviso } = textoFechas(tarea);
  const resaltada = tieneNovedad(tarea) || ultimoDia;

  return (
    <View style={[estilos.marco, resaltada && estilos.marcoResaltado]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${tituloModulo}, tarea ${numero}`}
        testID="tarjeta-practica"
        style={estilos.tarjeta}
        onPress={onPress}
      >
        <View style={estilos.fila}>
          <PatronModulo tarea={tarea} />
          <View style={estilos.textosTarjeta}>
            <View style={estilos.cabeceraTarjeta}>
              <Text style={[textos.cuerpo, estilos.flex]} numberOfLines={1}>
                {`Tarea #${numero}`}
              </Text>
              <PastillaEstado tarea={tarea} />
            </View>
            <Text style={textos.cuerpoGrande} numberOfLines={2} testID="titulo-tarjeta-practica">
              {tituloModulo}
            </Text>
          </View>
        </View>

        {tareaNueva || feedbackNuevo || ultimoDia ? (
          <View style={estilos.filaNovedades}>
            {ultimoDia ? <Novedad texto="Último día" testID="badge-ultimo-dia" /> : null}
            {tareaNueva ? <Novedad texto="Tarea nueva" testID="novedad-tarea-nueva" /> : null}
            {feedbackNuevo ? <Novedad texto="Feedback nuevo" testID="novedad-feedback-nuevo" /> : null}
          </View>
        ) : null}

        <View style={estilos.pie}>
          <Text
            style={[textos.cuerpo, estilos.flex, aviso === 'vencida' && estilos.textoVencida]}
            numberOfLines={1}
          >
            {fechas}
          </Text>
          <Text style={textos.cuerpoSemibold}>Ver tarea →</Text>
        </View>
      </Pressable>
    </View>
  );
};

// Lo que dice el feedback, tal y como lo ve la familia (el texto aprobado o el que escribió la terapeuta)
const textoDelFeedback = (t: PracticaFamilia): string => {
  const f = t.feedback;
  if (!f) return '';
  const texto = f.resumen_aprobado ? f.transcripcion : f.resumen_escrito ?? f.transcripcion;
  return texto?.replace(/\s+/g, ' ').trim() ?? '';
};

// ---- Tarjeta pequeña con el último feedback recibido: lleva a esa práctica, a su pestaña «Feedback» ----
export const TarjetaFeedbackReciente = ({ tarea, onVer }: { tarea: PracticaFamilia; onVer: () => void }) => {
  const esMovil = useEsMovil();
  const nuevo = esFeedbackNuevo(tarea);
  const enviado = tarea.feedback?.enviado_en ?? tarea.feedback?.fecha_evaluacion ?? null;
  const texto = textoDelFeedback(tarea);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver el último feedback, de ${tarea.modulos?.titulo ?? 'tu práctica'}${nuevo ? ', nuevo' : ''}`}
      testID="tarjeta-feedback-reciente"
      style={[estilos.feedbackReciente, esMovil && estilos.feedbackRecienteMovil]}
      onPress={onVer}
    >
      <PatronModulo tarea={tarea} tam={esMovil ? 48 : 56} />
      <View style={estilos.textosFeedback}>
        <View style={estilos.cabeceraTarjeta}>
          <Text style={textos.cuerpo}>{`Último feedback${enviado ? ` · ${fechaCortaTarea(enviado)}` : ''}`}</Text>
          {nuevo ? <Novedad texto="Nuevo" testID="feedback-reciente-nuevo" /> : null}
        </View>
        <Text style={textos.cuerpoGrande} numberOfLines={1}>
          {tarea.modulos?.titulo || 'Módulo asignado'}
        </Text>
        {texto ? (
          <Text style={[textos.cuerpo, estilos.textoSecundario]} numberOfLines={2}>
            {`«${texto}»`}
          </Text>
        ) : null}
      </View>
      {esMovil ? null : <Text style={textos.cuerpoSemibold}>Ver feedback →</Text>}
    </Pressable>
  );
};

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  pestanas: { flexDirection: 'row', minHeight: 48, borderRadius: 8, overflow: 'hidden', backgroundColor: colores.blanco },
  pestanasMovil: { flexWrap: 'wrap' },
  pestana: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  // Móvil: dos pestañas por fila
  pestanaMovil: { flexBasis: '50%', flexGrow: 0 },
  pestanaActiva: { backgroundColor: colores.azul },
  puntoNuevo: { width: 10, height: 10, borderRadius: 5, backgroundColor: colores.naranja },
  marco: { borderRadius: 16 },
  // Con novedad: la franja amarilla a la izquierda, como la práctica elegida en «Evidencias»
  marcoResaltado: { backgroundColor: colores.amarillo, paddingLeft: 8 },
  tarjeta: { gap: 16, padding: 24, borderRadius: 16, backgroundColor: colores.blanco },
  fila: { flexDirection: 'row', gap: 16 },
  indicador: { borderRadius: 10, overflow: 'hidden' },
  textosTarjeta: { flex: 1, gap: 8, justifyContent: 'space-between' },
  cabeceraTarjeta: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  pastilla: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  textoPastilla: { ...textos.micro, fontSize: 13 },
  filaNovedades: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  novedad: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pie: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  textoVencida: { color: '#B71C1C' },
  textoSecundario: { color: colores.textoSecundario },
  feedbackReciente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 24,
    borderRadius: 16,
    backgroundColor: colores.blanco,
  },
  feedbackRecienteMovil: { padding: 16, alignItems: 'flex-start' },
  textosFeedback: { flex: 1, gap: 6 },
});

// Busca por el nombre del módulo o por las instrucciones, sin tener en cuenta mayúsculas ni tildes
const normalizar = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export const filtrarPracticas = (lista: PracticaFamilia[], busqueda: string): PracticaFamilia[] => {
  const q = normalizar(busqueda);
  if (!q) return lista;
  return lista.filter(
    (t) => normalizar(t.modulos?.titulo ?? '').includes(q) || normalizar(t.instrucciones ?? '').includes(q),
  );
};
