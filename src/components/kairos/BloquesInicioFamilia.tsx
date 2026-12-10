import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image, ImageSource } from 'expo-image';
import { colores, fuentes, textos } from '../../tema/kairos';
import { INICIALES_DIAS, NOMBRES_MESES, aTextoISO, inicioDelDia } from '../../services/calendarioService';
import { ZONA_TACTIL_MINIMA, useEsMovil } from '../../hooks/useEsMovil';
import { PatronModulo, patronDeModulo } from '../../services/inicioTerapeutaService';
import { subtituloDeModulo } from '../../services/pacientesTerapeutaService';
import { ModuloPractica, PracticaFamilia } from '../../services/panelFamiliaService';
import {
  colorBaseDePatron,
  conteoActividadPorDia,
  diasConTareasVencidas,
  fechaCortaTarea,
  fechaDiaMes,
  patronDeModuloOAzar,
} from '../../services/inicioFamiliaService';
import {
  esUltimoDiaDePlazo,
  estaTareaVencida,
  fechaLimiteADate,
  formatearFechaLimite,
} from '../../services/plazoTareaService';

// Bloques visuales del inicio de la familia (Figma: «INICIO - FAMILIA»).

const FLECHA_VERDE: ImageSource = require('../../../assets/kairos/flecha-modulo.svg');
const FLECHA_NEGRA: ImageSource = require('../../../assets/kairos/flecha-modulo-hover.svg');

// Patrones vectoriales SVG sin pérdida de calidad a cualquier tamaño (evitan el pixelado de los PNG 225×225)
const PATRONES_VECTOR: Record<PatronModulo, ImageSource> = {
  'intencion-comunicativa': require('../../../assets/kairos/patron-intencion-comunicativa-vector.svg'),
  'reloj-de-la-calma': require('../../../assets/kairos/patron-reloj-de-la-calma-vector.svg'),
  'el-espejo': require('../../../assets/kairos/patron-el-espejo-vector.svg'),
  'manos-a-la-obra': require('../../../assets/kairos/patron-manos-a-la-obra-vector.svg'),
  'mis-primeras-palabras': require('../../../assets/kairos/patron-mis-primeras-palabras-vector.svg'),
};

const hexATransparente = (hex: string): string => {
  const limpio = hex.replace('#', '');
  if (limpio.length !== 6) return 'rgba(0,0,0,0)';
  const r = parseInt(limpio.slice(0, 2), 16);
  const g = parseInt(limpio.slice(2, 4), 16);
  const b = parseInt(limpio.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, 0)`;
};

// Degradado lateral en web: mantiene el color sólido más allá del borde izquierdo de la imagen del patrón
// y se disuelve al mismo color con opacidad 0 para evitar cortes o bordes redondeados visibles.
const estiloDegradadoWeb = (colorHex: string, inicio = '42%', fin = '84%') =>
  Platform.OS === 'web'
    ? ({
        backgroundImage: `linear-gradient(90deg, ${colorHex} 0%, ${colorHex} ${inicio}, ${hexATransparente(colorHex)} ${fin})`,
      } as any)
    : undefined;

// ---- 0. Aviso de último día de plazo ----
export const AvisoUltimoDia = ({
  tareas,
  onAbrirTarea,
}: {
  tareas: PracticaFamilia[];
  onAbrirTarea: (tareaId: string) => void;
}) => {
  if (tareas.length === 0) return null;
  const primera = tareas[0];
  const nombres = tareas.map((t) => t.modulos?.titulo ?? 'Práctica pendiente').join(', ');
  const mensaje =
    tareas.length === 1
      ? `Hoy es el último día para realizar «${nombres}». Complétala antes de que termine el día.`
      : `Hoy es el último día para realizar ${tareas.length} tareas: ${nombres}.`;

  return (
    <View style={estilos.avisoUltimoDia} testID="aviso-ultimo-dia">
      <View style={estilos.avisoUltimoDiaTextos}>
        <Text style={estilos.avisoUltimoDiaTitulo}>⏰ Recordatorio · Último día de plazo</Text>
        <Text style={estilos.avisoUltimoDiaCuerpo}>{mensaje}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir tarea que vence hoy"
        testID="boton-abrir-ultimo-dia"
        style={estilos.botonUltimoDia}
        onPress={() => onAbrirTarea(primera.id)}
      >
        <Text style={estilos.textoBotonUltimoDia}>Realizar ahora</Text>
      </Pressable>
    </View>
  );
};

// ---- 1. Banner principal «Para hacer hoy» ----
export const BannerParaHacerHoy = ({
  tarea,
  numeroOrden = 1,
  nombreTerapeuta,
  onContinuar,
}: {
  tarea: PracticaFamilia | null;
  numeroOrden?: number;
  nombreTerapeuta?: string | null;
  onContinuar: (tareaId?: string) => void;
}) => {
  const tituloModulo = tarea?.modulos?.titulo ?? '¡Todo al día!';
  const patron: PatronModulo = tarea
    ? patronDeModuloOAzar(tarea.modulos?.id ?? tarea.id, tituloModulo)
    : 'reloj-de-la-calma';
  const colorFondo = tarea ? colorBaseDePatron(patron) : colores.verde;
  const esUltimoDia = tarea ? esUltimoDiaDePlazo(tarea) : false;
  const fechaLimiteTexto = tarea ? formatearFechaLimite(tarea.fecha_limite) : null;

  const detalles = tarea
    ? [
        `Tarea #${numeroOrden}`,
        tituloModulo,
        esUltimoDia
          ? `Vence hoy (${fechaLimiteTexto})`
          : fechaLimiteTexto
          ? `Límite: ${fechaLimiteTexto}`
          : tarea.fecha_asignacion
          ? fechaCortaTarea(tarea.fecha_asignacion)
          : null,
        nombreTerapeuta ? `Asignada por ${nombreTerapeuta}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Habéis completado todas las prácticas pendientes. ¡Gran trabajo en familia!';

  return (
    <View style={[estilos.banner, { backgroundColor: colorFondo }]} testID="banner-para-hacer-hoy">
      <Image
        source={PATRONES_VECTOR[patron]}
        style={estilos.bannerPatron}
        contentFit="cover"
      />
      <View
        style={[
          estilos.bannerCapaFade,
          Platform.OS !== 'web' && { backgroundColor: colorFondo, opacity: 0.72 },
          estiloDegradadoWeb(colorFondo, '42%', '84%'),
        ]}
        pointerEvents="none"
      />

      <View style={estilos.bannerContenido}>
        <View style={estilos.bannerFilaSuperior}>
          <Text style={[textos.cuerpo, !tarea && estilos.textoBlanco]}>Para hacer hoy</Text>
          <View style={estilos.pildoraBlanca}>
            <Text style={estilos.textoPildoraBlanca}>
              {!tarea ? 'Al día' : esUltimoDia ? 'Último día' : 'En curso'}
            </Text>
          </View>
        </View>

        <Text style={[estilos.bannerTitulo, !tarea && estilos.textoBlanco]} numberOfLines={2}>
          {tituloModulo}
        </Text>
        <Text style={[estilos.bannerMeta, !tarea && estilos.textoBlanco]} numberOfLines={2}>
          {detalles}
        </Text>

        <Pressable
          accessibilityRole="button"
          testID="boton-continuar-tarea"
          style={estilos.botonBanner}
          onPress={() => onContinuar(tarea?.id)}
        >
          <Text style={estilos.textoBotonBanner}>{tarea ? 'Continuar tarea' : 'Ver mis tareas'}</Text>
        </Pressable>
      </View>
    </View>
  );
};

// ---- 2. Tres tarjetas de métricas de colores (Completadas / Pendientes / Logros) ----
const TarjetaMetrica = ({
  valor,
  titulo,
  subtitulo,
  color,
  patron,
  testID,
}: {
  valor: number;
  titulo: string;
  subtitulo: string;
  color: string;
  patron: PatronModulo;
  testID: string;
}) => (
  <View
    style={[estilos.tarjetaMetrica, { backgroundColor: color }]}
    accessibilityLabel={`${valor} ${titulo}`}
    testID={testID}
  >
    <Image source={PATRONES_VECTOR[patron]} style={estilos.metricaPatron} contentFit="cover" />
    <View
      style={[
        estilos.metricaFade,
        Platform.OS !== 'web' && { backgroundColor: color, opacity: 0.45 },
        estiloDegradadoWeb(color, '55%', '94%'),
      ]}
      pointerEvents="none"
    />
    <View style={estilos.metricaContenido}>
      <Text style={estilos.metricaNumero}>{valor}</Text>
      <View style={estilos.metricaTextos}>
        <Text style={estilos.metricaTitulo}>{titulo}</Text>
        <Text style={estilos.metricaSubtitulo}>{subtitulo}</Text>
      </View>
    </View>
  </View>
);

export const TarjetasResumenFamilia = ({
  completadas,
  pendientes,
  logros,
}: {
  completadas: number;
  pendientes: number;
  logros: number;
}) => {
  const { width } = useWindowDimensions();
  const compacto = width < 640;

  return (
    <View style={[estilos.filaMetricas, compacto && estilos.filaMetricasCompacta]}>
      <TarjetaMetrica
        valor={completadas}
        titulo="Tareas completadas"
        subtitulo="¡Sigue así!"
        color={colores.amarillo}
        patron="intencion-comunicativa"
        testID="metrica-completadas"
      />
      <TarjetaMetrica
        valor={pendientes}
        titulo="Tareas pendientes"
        subtitulo="Un paso a la vez"
        color={colores.naranja}
        patron="manos-a-la-obra"
        testID="metrica-pendientes"
      />
      <TarjetaMetrica
        valor={logros}
        titulo="Logros"
        subtitulo="¡Enhorabuena!"
        color={colores.azul}
        patron="mis-primeras-palabras"
        testID="metrica-logros"
      />
    </View>
  );
};

// ---- 3. Tarjeta «Mis tareas» ----
const MAX_TAREAS_INICIO = 4;

export const ListaMisTareas = ({
  tareas,
  onVerTodas,
  onVerTarea,
}: {
  tareas: PracticaFamilia[];
  onVerTodas: () => void;
  onVerTarea: (tareaId: string) => void;
}) => {
  const esMovil = useEsMovil();
  const visibles = tareas.slice(0, MAX_TAREAS_INICIO);

  return (
    <View style={estilos.tarjetaMisTareas} testID="bloque-mis-tareas">
      <View style={estilos.cabeceraMisTareas}>
        <Text style={[textos.tituloSeccion, estilos.flex]}>Mis tareas</Text>
        <Pressable
          accessibilityRole="link"
          onPress={onVerTodas}
          testID="enlace-ver-todas-tareas"
          style={esMovil && estilos.enlaceMovil}
        >
          <Text style={textos.cuerpo}>Ver todas →</Text>
        </Pressable>
      </View>

      {visibles.length === 0 ? (
        <Text style={textos.cuerpo}>Todavía no tenéis tareas asignadas.</Text>
      ) : (
        <View style={estilos.listaFilasTareas}>
          {visibles.map((t, idx) => {
            const completada = t.estado === 'completada' || t.estado === 'evaluada';
            const vencida = estaTareaVencida(t);
            const ultimoDia = esUltimoDiaDePlazo(t);
            const fechaLimiteTexto = formatearFechaLimite(t.fecha_limite);
            const tituloModulo = t.modulos?.titulo ?? 'Módulo asignado';
            const subtitulo = t.instrucciones?.trim() || t.modulos?.objetivo || tituloModulo;
            const textoFecha = vencida && fechaLimiteTexto
              ? `Plazo vencido · ${fechaLimiteTexto}`
              : ultimoDia && fechaLimiteTexto
              ? `Último día · Hoy (${fechaLimiteTexto})`
              : fechaLimiteTexto && !completada
              ? `${fechaCortaTarea(t.fecha_asignacion)} · Límite ${fechaLimiteTexto}`
              : fechaCortaTarea(t.fecha_asignacion);

            return (
              <View
                key={t.id}
                testID="fila-mis-tareas"
                style={[estilos.filaTarea, idx < visibles.length - 1 && estilos.filaTareaConBorde]}
              >
                <View style={estilos.tareaInfo}>
                  <Text style={estilos.tareaTitulo} numberOfLines={1}>
                    {tituloModulo}
                  </Text>
                  <Text style={estilos.tareaSubtitulo} numberOfLines={1}>
                    {subtitulo}
                  </Text>
                  <Text style={[estilos.tareaFecha, vencida && estilos.tareaFechaVencida]}>
                    {textoFecha}
                  </Text>
                </View>

                <View style={estilos.tareaAcciones}>
                  <View
                    style={[
                      estilos.badgeEstado,
                      completada
                        ? estilos.badgeCompletada
                        : vencida
                        ? estilos.badgeVencida
                        : ultimoDia
                        ? estilos.badgeUltimoDia
                        : estilos.badgePendiente,
                    ]}
                  >
                    <Text style={[estilos.textoBadgeEstado, vencida && estilos.textoBadgeVencida]}>
                      {completada ? 'Completada' : vencida ? 'Plazo vencido' : ultimoDia ? 'Último día' : 'Pendiente'}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={`Ver tarea ${tituloModulo}`}
                    onPress={() => onVerTarea(t.id)}
                    style={esMovil && estilos.enlaceMovil}
                  >
                    <Text style={estilos.enlaceVerTarea}>Ver tarea →</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

// ---- 4. Columna derecha: Calendario + «Tu semana, paso a paso» (pendientes por orden de llegada) ----
const MAX_PENDIENTES_AGENDA = 5;

export const AgendaFamilia = ({
  practicas,
  pendientesOrdenadas,
  hoy = new Date(),
  onAbrirCalendario,
  onAbrirTarea,
}: {
  practicas: PracticaFamilia[];
  pendientesOrdenadas: PracticaFamilia[];
  hoy?: Date;
  onAbrirCalendario: () => void;
  onAbrirTarea: (tareaId: string) => void;
}) => {
  const [diaElegido, setDiaElegido] = useState(() => inicioDelDia(hoy));
  const [vista, setVista] = useState({ anio: hoy.getFullYear(), mes: hoy.getMonth() });

  const elegido = inicioDelDia(diaElegido).getTime();
  useEffect(() => {
    const d = new Date(elegido);
    setVista({ anio: d.getFullYear(), mes: d.getMonth() });
  }, [elegido]);

  const actividadPorDia = useMemo(() => conteoActividadPorDia(practicas), [practicas]);
  const vencidasPorDia = useMemo(() => diasConTareasVencidas(practicas, hoy), [practicas, hoy]);

  // Construcción del mes empezando en lunes
  const primero = new Date(vista.anio, vista.mes, 1);
  const desfase = (primero.getDay() + 6) % 7;
  const inicio = new Date(vista.anio, vista.mes, 1 - desfase);
  const ultimo = new Date(vista.anio, vista.mes + 1, 0);
  const semanas = Math.ceil((desfase + ultimo.getDate()) / 7);
  const dias = Array.from(
    { length: semanas * 7 },
    (_, i) => new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i),
  );

  const esMovil = useEsMovil();
  const irAMes = (cambio: number) =>
    setVista((v) => {
      const f = new Date(v.anio, v.mes + cambio, 1);
      return { anio: f.getFullYear(), mes: f.getMonth() };
    });

  const nombreMes = NOMBRES_MESES[vista.mes];
  const claveElegido = aTextoISO(diaElegido);
  const eventosDiaElegido = actividadPorDia.get(claveElegido) ?? 0;
  const vencidasDiaElegido = vencidasPorDia.get(claveElegido) ?? 0;

  const textoPieCalendario =
    vencidasDiaElegido > 0
      ? `${fechaDiaMes(diaElegido)} · Plazo vencido (${vencidasDiaElegido} ${
          vencidasDiaElegido === 1 ? 'tarea sin realizar' : 'tareas sin realizar'
        })`
      : eventosDiaElegido > 0
      ? `${fechaDiaMes(diaElegido)} · ${eventosDiaElegido} ${eventosDiaElegido === 1 ? 'actividad' : 'actividades'}`
      : `${fechaDiaMes(diaElegido)} · ${pendientesOrdenadas.length} ${
          pendientesOrdenadas.length === 1 ? 'quehacer pendiente' : 'quehaceres pendientes'
        }`;

  return (
    <View style={estilos.agendaContenedor} testID="agenda-familia">
      {/* Calendario superior blanco */}
      <View style={[estilos.calendarioBlanco, esMovil && estilos.calendarioMovil]} testID="calendario-familia">
        <View style={estilos.cabeceraMes}>
          <Text style={[estilos.tituloMes, estilos.flex]}>
            {`${nombreMes.charAt(0).toUpperCase()}${nombreMes.slice(1)} ${vista.anio}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mes anterior"
            style={[estilos.botonMes, esMovil && estilos.botonMovil]}
            onPress={() => irAMes(-1)}
          >
            <Text style={estilos.flechaMes}>‹</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mes siguiente"
            style={[estilos.botonMes, esMovil && estilos.botonMovil]}
            onPress={() => irAMes(1)}
          >
            <Text style={estilos.flechaMes}>›</Text>
          </Pressable>
        </View>

        <View style={[estilos.semana, esMovil && estilos.semanaMovil]}>
          {INICIALES_DIAS.map((d) => (
            <Text key={d} style={estilos.inicialDia}>
              {d}
            </Text>
          ))}
        </View>

        {Array.from({ length: semanas }, (_, s) => (
          <View key={s} style={[estilos.semana, esMovil && estilos.semanaMovil]}>
            {dias.slice(s * 7, s * 7 + 7).map((d) => {
              const fueraDeMes = d.getMonth() !== vista.mes;
              const esElegido = d.getTime() === elegido;
              const clave = aTextoISO(d);
              const tieneVencida = (vencidasPorDia.get(clave) ?? 0) > 0;
              const marcas = Math.min(tieneVencida ? 1 : 2, actividadPorDia.get(clave) ?? 0);

              return (
                <Pressable
                  key={d.getTime()}
                  accessibilityRole="button"
                  accessibilityState={{ selected: esElegido }}
                  testID={`calendario-familia-dia-${clave}`}
                  style={[estilos.dia, esMovil && estilos.diaMovil, esElegido && estilos.diaElegido]}
                  onPress={() => setDiaElegido(inicioDelDia(d))}
                >
                  <Text style={[estilos.textoDia, fueraDeMes && estilos.textoFueraDeMes]}>
                    {d.getDate()}
                  </Text>
                  {tieneVencida || marcas > 0 ? (
                    <View style={estilos.filaPuntos}>
                      {tieneVencida ? (
                        <View
                          testID={`marca-vencida-${clave}`}
                          accessibilityLabel="Plazo vencido"
                          style={estilos.puntoVencida}
                        />
                      ) : null}
                      {Array.from({ length: marcas }, (_, i) => (
                        <View key={i} style={estilos.puntoDia} />
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}

        {vencidasPorDia.size > 0 ? (
          <View style={estilos.leyendaVencida} testID="leyenda-plazo-vencido">
            <View style={estilos.puntoVencida} />
            <Text style={estilos.textoLeyendaVencida}>Plazo vencido (tarea sin realizar)</Text>
          </View>
        ) : null}

        <Pressable accessibilityRole="link" onPress={onAbrirCalendario} style={[estilos.pieCalendario, esMovil && estilos.enlaceMovil]}>
          <Text style={[estilos.textoPieCalendario, vencidasDiaElegido > 0 && estilos.textoPieVencido]}>
            {textoPieCalendario}
          </Text>
        </Pressable>
      </View>

      {/* Sección inferior amarilla: «Tu semana, paso a paso» — tareas sin hacer en orden de llegada */}
      <View style={estilos.tuSemana} testID="bloque-tu-semana">
        <Text style={estilos.tituloTuSemana}>Tu semana, paso a paso</Text>

        {pendientesOrdenadas.length === 0 ? (
          <Text style={textos.cuerpo}>No tienes tareas pendientes. ¡Muy bien hecho!</Text>
        ) : (
          <View style={estilos.listaTuSemana}>
            {pendientesOrdenadas.slice(0, MAX_PENDIENTES_AGENDA).map((tarea) => {
              const titulo = tarea.modulos?.titulo ?? 'Práctica pendiente';
              const limiteDate = fechaLimiteADate(tarea.fecha_limite);
              const etiquetaFecha = esUltimoDiaDePlazo(tarea, hoy)
                ? 'Hoy · Último día'
                : limiteDate
                ? `Límite ${fechaDiaMes(limiteDate)}`
                : fechaCortaTarea(tarea.fecha_asignacion, hoy);
              return (
                <Pressable
                  key={tarea.id}
                  testID="item-tu-semana"
                  accessibilityRole="button"
                  style={[estilos.filaTuSemana, esMovil && estilos.enlaceMovil]}
                  onPress={() => onAbrirTarea(tarea.id)}
                >
                  <Text style={estilos.fechaTuSemana}>{etiquetaFecha}</Text>
                  <Text style={[textos.cuerpo, estilos.flex]} numberOfLines={2}>
                    {`Practicar ${titulo}.`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

// ---- 5. Carrusel «Mis módulos» con animación de patrón emergente arriba y flecha negra al pasar el ratón ----
const ALTURA_PATRON_HOVER = 58;

const TarjetaModuloFamilia = ({
  modulo,
  onPress,
}: {
  modulo: ModuloPractica;
  onPress: () => void;
}) => {
  const [encimaTarjeta, setEncimaTarjeta] = useState(false);
  const animHover = useRef(new Animated.Value(0)).current;

  const patron = useMemo(() => patronDeModuloOAzar(modulo.id, modulo.titulo), [modulo.id, modulo.titulo]);
  const subtitulo = subtituloDeModulo(patronDeModulo(modulo.titulo), modulo.objetivo ?? '');

  const primerRenderRef = useRef(true);
  useEffect(() => {
    if (primerRenderRef.current) {
      primerRenderRef.current = false;
      return;
    }
    const animacion = Animated.timing(animHover, {
      toValue: encimaTarjeta ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animacion.start();
    return () => animacion.stop();
  }, [encimaTarjeta, animHover]);

  // La tarjeta blanca interior desciende suavemente para que emerja el patrón por la parte superior
  const desplazamientoSuperior = animHover.interpolate({
    inputRange: [0, 1],
    outputRange: [0, ALTURA_PATRON_HOVER],
  });
  const escalaPatron = animHover.interpolate({
    inputRange: [0, 1],
    outputRange: [1.08, 1],
  });
  const opacidadPatron = animHover.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir módulo ${modulo.titulo}`}
      testID={`tarjeta-modulo-familia-${modulo.id}`}
      onPress={onPress}
      onHoverIn={() => setEncimaTarjeta(true)}
      onHoverOut={() => setEncimaTarjeta(false)}
      style={estilos.tarjetaModulo}
    >
      {/* Capa superior del patrón que emerge suavemente al hacer hover (siempre precargada para evitar parpadeos) */}
      <Animated.View
        pointerEvents="none"
        style={[
          estilos.capaPatronModulo,
          {
            opacity: opacidadPatron,
            transform: [{ scale: escalaPatron }],
          },
        ]}
      >
        <Image
          testID={encimaTarjeta ? `patron-hover-modulo-${modulo.id}` : undefined}
          source={PATRONES_VECTOR[patron]}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      </Animated.View>

      {/* Tarjeta blanca interior con esquinas superiores redondeadas que desliza hacia abajo */}
      <Animated.View
        style={[
          estilos.contenidoModulo,
          {
            top: desplazamientoSuperior,
          },
        ]}
      >
        <Text style={estilos.tituloModuloCard} numberOfLines={2}>
          {modulo.titulo}
        </Text>

        <View style={estilos.pieModuloCard}>
          <Text style={estilos.subtituloModuloCard} numberOfLines={3}>
            {subtitulo}
          </Text>
          {/* View (no Pressable/button anidado) para evitar <button> dentro de <button> en HTML */}
          <View
            accessibilityState={{ selected: encimaTarjeta }}
            testID={`flecha-modulo-familia-${modulo.id}`}
          >
            <Image
              source={encimaTarjeta ? FLECHA_NEGRA : FLECHA_VERDE}
              style={estilos.iconoFlechaModulo}
              contentFit="contain"
            />
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
};

export const CarruselMisModulos = ({
  modulos,
  onElegirModulo,
}: {
  modulos: ModuloPractica[];
  onElegirModulo: (moduloId: string) => void;
}) => {
  const [scrollX, setScrollX] = useState(0);
  const [anchoContenido, setAnchoContenido] = useState(1);
  const [anchoVista, setAnchoVista] = useState(1);

  const manejarScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrollX(e.nativeEvent.contentOffset.x);
  };

  const desplazable = Math.max(0, anchoContenido - anchoVista);
  const proporcionThumb = anchoContenido > anchoVista ? Math.max(0.14, Math.min(1, anchoVista / anchoContenido)) : 1;
  const progreso = desplazable > 0 ? Math.max(0, Math.min(1, scrollX / desplazable)) : 0;
  const leftPorcentaje = progreso * (1 - proporcionThumb) * 100;

  return (
    <View style={estilos.seccionModulos} testID="bloque-mis-modulos">
      <Text style={textos.tituloSeccion}>Mis módulos</Text>

      {modulos.length === 0 ? (
        <Text style={textos.cuerpo}>Todavía no hay módulos con tareas para este paciente.</Text>
      ) : (
        <View style={estilos.contenedorCarrusel}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.carruselModulos}
            onScroll={manejarScroll}
            scrollEventThrottle={16}
            onContentSizeChange={(w) => setAnchoContenido(w)}
            onLayout={(e) => setAnchoVista(e.nativeEvent.layout.width)}
            testID="carrusel-mis-modulos"
          >
            {modulos.map((m) => (
              <TarjetaModuloFamilia
                key={m.id}
                modulo={m}
                onPress={() => onElegirModulo(m.id)}
              />
            ))}
          </ScrollView>

          {/* Barra visual de progreso del carrusel (como en Figma) */}
          <View style={estilos.pistaScroll}>
            <View
              style={[
                estilos.pulgarScroll,
                {
                  width: `${proporcionThumb * 100}%`,
                  left: `${leftPorcentaje}%`,
                },
              ]}
            />
          </View>
        </View>
      )}
    </View>
  );
};

// Re-export auxiliar por si algún test o pantalla necesita el color de un patrón
export { colorBaseDePatron };

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  textoBlanco: { color: colores.blanco },

  // 1. Banner «Para hacer hoy»
  banner: {
    borderRadius: 24,
    minHeight: 204,
    overflow: 'hidden',
    position: 'relative',
  },
  bannerPatron: {
    position: 'absolute',
    top: -12,
    right: -12,
    bottom: -12,
    width: '68%',
  },
  bannerCapaFade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  bannerContenido: {
    padding: 28,
    gap: 6,
    justifyContent: 'space-between',
    zIndex: 1,
  },
  bannerFilaSuperior: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pildoraBlanca: {
    backgroundColor: colores.blanco,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
  },
  textoPildoraBlanca: {
    fontFamily: fuentes.semibold,
    fontSize: 12,
    color: colores.texto,
  },
  bannerTitulo: {
    fontFamily: fuentes.bold,
    fontSize: 30,
    lineHeight: 36,
    color: colores.texto,
    marginTop: 6,
    maxWidth: '75%',
  },
  bannerMeta: {
    fontFamily: fuentes.regular,
    fontSize: 13,
    color: colores.texto,
    marginTop: 2,
    maxWidth: '78%',
  },
  botonBanner: {
    marginTop: 20,
    backgroundColor: colores.fondo,
    borderRadius: 10,
    height: 46,
    width: 248,
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotonBanner: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.texto,
  },

  // 2. Tres métricas de colores
  filaMetricas: {
    flexDirection: 'row',
    gap: 16,
  },
  filaMetricasCompacta: {
    flexDirection: 'column',
  },
  tarjetaMetrica: {
    flex: 1,
    minHeight: 138,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  metricaPatron: {
    position: 'absolute',
    top: -10,
    right: -10,
    bottom: -10,
    width: '60%',
  },
  metricaFade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  metricaContenido: {
    flex: 1,
    padding: 18,
    justifyContent: 'space-between',
    zIndex: 1,
  },
  metricaNumero: {
    fontFamily: fuentes.semibold,
    fontSize: 32,
    color: colores.texto,
  },
  metricaTextos: {
    gap: 2,
    marginTop: 12,
  },
  metricaTitulo: {
    fontFamily: fuentes.bold,
    fontSize: 15,
    color: colores.texto,
  },
  metricaSubtitulo: {
    fontFamily: fuentes.regular,
    fontSize: 13,
    color: colores.texto,
  },

  // 3. Mis tareas
  tarjetaMisTareas: {
    backgroundColor: colores.blanco,
    borderRadius: 24,
    padding: 24,
    gap: 16,
  },
  cabeceraMisTareas: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listaFilasTareas: {
    gap: 0,
  },
  filaTarea: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 14,
  },
  filaTareaConBorde: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  tareaInfo: {
    flex: 1,
    gap: 3,
  },
  tareaTitulo: {
    fontFamily: fuentes.bold,
    fontSize: 16,
    color: colores.texto,
  },
  tareaSubtitulo: {
    fontFamily: fuentes.regular,
    fontSize: 12,
    color: '#A0A0A0',
  },
  tareaFecha: {
    fontFamily: fuentes.regular,
    fontSize: 12,
    color: colores.texto,
    marginTop: 2,
  },
  tareaFechaVencida: {
    color: '#B71C1C',
  },
  tareaAcciones: {
    alignItems: 'flex-end',
    gap: 10,
  },
  badgeEstado: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    minWidth: 88,
    alignItems: 'center',
  },
  badgeCompletada: {
    backgroundColor: colores.amarillo,
  },
  badgePendiente: {
    backgroundColor: '#C9C9C9',
  },
  badgeUltimoDia: {
    backgroundColor: '#FFE0B2',
  },
  badgeVencida: {
    backgroundColor: '#FDECEA',
  },
  textoBadgeEstado: {
    fontFamily: fuentes.semibold,
    fontSize: 12,
    color: colores.texto,
  },
  textoBadgeVencida: {
    color: '#B71C1C',
  },
  avisoUltimoDia: {
    backgroundColor: '#FFF4E5',
    borderWidth: 1.5,
    borderColor: colores.naranja,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  avisoUltimoDiaTextos: {
    flex: 1,
    minWidth: 220,
    gap: 4,
  },
  avisoUltimoDiaTitulo: {
    fontFamily: fuentes.bold,
    fontSize: 15,
    color: '#9A3412',
  },
  avisoUltimoDiaCuerpo: {
    ...textos.cuerpo,
    fontSize: 14,
    color: colores.texto,
  },
  botonUltimoDia: {
    backgroundColor: colores.naranja,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoBotonUltimoDia: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.blanco,
  },
  enlaceVerTarea: {
    fontFamily: fuentes.regular,
    fontSize: 13,
    color: colores.texto,
  },

  // 4. Agenda derecha (Calendario + Tu semana, paso a paso)
  agendaContenedor: {
    borderRadius: 28,
    backgroundColor: colores.amarilloSuave,
    overflow: 'hidden',
  },
  calendarioBlanco: {
    backgroundColor: colores.blanco,
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingVertical: 20,
    gap: 10,
  },
  cabeceraMes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tituloMes: {
    ...textos.tituloSeccion,
    fontSize: 17,
    lineHeight: 24,
  },
  // Móvil (UT 1797): zonas táctiles de 44 px
  enlaceMovil: { minHeight: ZONA_TACTIL_MINIMA, justifyContent: 'center' },
  botonMovil: { width: ZONA_TACTIL_MINIMA, height: ZONA_TACTIL_MINIMA },
  diaMovil: { height: ZONA_TACTIL_MINIMA },
  semanaMovil: { gap: 0 },
  calendarioMovil: { paddingHorizontal: 8 },
  botonMes: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.fondo,
  },
  flechaMes: {
    ...textos.tituloSeccion,
    fontSize: 20,
    lineHeight: 26,
  },
  semana: {
    flexDirection: 'row',
    gap: 4,
  },
  inicialDia: {
    ...textos.micro,
    flex: 1,
    textAlign: 'center',
    color: colores.diaSemana,
  },
  dia: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaElegido: {
    backgroundColor: colores.amarillo,
  },
  textoDia: {
    ...textos.micro,
    fontSize: 13,
    color: colores.texto,
  },
  textoFueraDeMes: {
    color: colores.diaFueraDeMes,
    opacity: 0.65,
  },
  filaPuntos: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 1,
  },
  puntoDia: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: colores.negro,
  },
  puntoVencida: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D93025',
  },
  leyendaVencida: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  textoLeyendaVencida: {
    fontFamily: fuentes.regular,
    fontSize: 11,
    color: '#B71C1C',
  },
  pieCalendario: {
    marginTop: 4,
    paddingTop: 4,
  },
  textoPieCalendario: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: '#2B6E8C',
  },
  textoPieVencido: {
    color: '#B71C1C',
  },
  tuSemana: {
    paddingHorizontal: 22,
    paddingVertical: 22,
    gap: 14,
  },
  tituloTuSemana: {
    fontFamily: fuentes.bold,
    fontSize: 20,
    color: colores.texto,
  },
  listaTuSemana: {
    gap: 12,
  },
  filaTuSemana: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  fechaTuSemana: {
    fontFamily: fuentes.bold,
    fontSize: 13,
    color: colores.texto,
    width: 102,
  },

  // 5. Carrusel «Mis módulos»
  seccionModulos: {
    gap: 20,
  },
  contenedorCarrusel: {
    gap: 14,
  },
  carruselModulos: {
    gap: 16,
    paddingVertical: 4,
  },
  tarjetaModulo: {
    width: 264,
    height: 236,
    borderRadius: 24,
    backgroundColor: colores.blanco,
    overflow: 'hidden',
    position: 'relative',
  },
  capaPatronModulo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
  },
  contenidoModulo: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 24,
    backgroundColor: colores.blanco,
    paddingHorizontal: 22,
    paddingVertical: 18,
    justifyContent: 'space-between',
    zIndex: 1,
  },
  tituloModuloCard: {
    fontFamily: fuentes.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colores.texto,
  },
  pieModuloCard: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  subtituloModuloCard: {
    ...textos.micro,
    fontSize: 13,
    lineHeight: 17,
    color: colores.negro,
    flex: 1,
  },
  iconoFlechaModulo: {
    width: 44,
    height: 44,
  },
  pistaScroll: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colores.blanco,
    overflow: 'hidden',
    position: 'relative',
  },
  pulgarScroll: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: 4,
    backgroundColor: colores.gris,
  },
});
