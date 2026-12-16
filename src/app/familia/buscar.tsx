import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Picker } from '@react-native-picker/picker';
import { obtenerTodosLosPacientes } from '../../services/tareasService';
import {
  PracticaFamilia,
  obtenerPracticasDelPaciente,
} from '../../services/panelFamiliaService';
import {
  obtenerPracticasConFeedbackFamilia,
  filtrarPorPalabra,
  obtenerModulosDeFeedbacks,
  filtrarPorModulos,
  filtrarPorPeriodoFecha,
  obtenerFechaEvaluacion,
} from '../../services/busquedaFeedbackService';
import { FeedbackDePractica } from '../../components/FeedbackDePractica';
import { CalendarioMes, CampoFecha } from '../../components/CalendarioFechas';
import { aTextoISO, inicioDelDia } from '../../services/calendarioService';
import { patronDeModuloOAzar } from '../../services/inicioFamiliaService';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import { PATRONES_VECTOR } from '../../components/kairos/BloquesInicioFamilia';
import { useEsMovil } from '../../hooks/useEsMovil';
import { useSelectorSimulado } from '../../hooks/useSelectorSimulado';
import { colores, fuentes, textos } from '../../tema/kairos';

// UT 1145 · «Buscar feedbacks» de la familia, con la interfaz KAIRÓS: en escritorio, los filtros a la izquierda
// y los resultados a la derecha; en el móvil, una sola columna.
const MODOS: { clave: ModoBusqueda; texto: string }[] = [
  { clave: 'palabra', texto: 'Por palabra' },
  { clave: 'modulo', texto: 'Por módulo' },
  { clave: 'fecha', texto: 'Por fecha' },
];

type ModoBusqueda = 'palabra' | 'modulo' | 'fecha';

// Enlace de texto («Limpiar búsqueda», «Marcar todos»…) con zona táctil de 44 px
const Enlace = ({ texto, onPress }: { texto: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={styles.enlace} hitSlop={4}>
    <Text style={[textos.cuerpoSemibold, styles.textoEnlace]}>{texto}</Text>
  </Pressable>
);

export default function BuscarFeedbacksScreen() {
  const router = useRouter();
  const esMovil = useEsMovil();
  const mostrarSelector = useSelectorSimulado(); // oculto: Cmd+Ctrl+T lo muestra u oculta
  const params = useLocalSearchParams<{ pacienteId?: string }>();

  const [pacientes, setPacientes] = useState<any[]>([]);
  const [pacienteActual, setPacienteActual] = useState<string | null>(params.pacienteId || null);

  const [cargando, setCargando] = useState(true);
  const [todasLasPracticas, setTodasLasPracticas] = useState<PracticaFamilia[]>([]);

  // Modos de búsqueda
  const [modo, setModo] = useState<ModoBusqueda>('palabra');

  // Estado del filtro por palabra
  const [palabra, setPalabra] = useState('');

  // Estado del filtro por módulo
  const [modulosSeleccionados, setModulosSeleccionados] = useState<string[]>([]);

  // Estado del filtro por fecha (UT 1585: se eligen en un calendario, no se escriben)
  const [fechaInicio, setFechaInicio] = useState<Date | null>(null);
  const [fechaFin, setFechaFin] = useState<Date | null>(null);
  const [calendarioAbierto, setCalendarioAbierto] = useState<'inicio' | 'fin' | null>(null);
  const hoy = useMemo(() => inicioDelDia(new Date()), []);

  const alternarCalendario = (cual: 'inicio' | 'fin') =>
    setCalendarioAbierto((actual) => (actual === cual ? null : cual));

  // Cargar lista de pacientes (simulación de login/sesión)
  useEffect(() => {
    const cargar = async () => {
      try {
        const datos = await obtenerTodosLosPacientes();
        setPacientes(datos || []);
        if (!pacienteActual && datos && datos.length > 0) {
          setPacienteActual(datos[0].id);
        }
      } catch (e) {
        console.error('Error al cargar pacientes:', e);
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, []);

  // Cargar prácticas del paciente actual
  useEffect(() => {
    if (!pacienteActual) return;
    const cargarPracticas = async () => {
      setCargando(true);
      try {
        const practicas = await obtenerPracticasDelPaciente(pacienteActual);
        setTodasLasPracticas(practicas || []);

        // Inicializar módulos seleccionados con todos los módulos disponibles
        const modulos = obtenerModulosDeFeedbacks(practicas || []);
        setModulosSeleccionados(modulos.map((m) => m.id));
      } catch (e) {
        console.error('Error al cargar prácticas:', e);
      } finally {
        setCargando(false);
      }
    };
    cargarPracticas();
  }, [pacienteActual]);

  // Lista base de prácticas evaluadas con feedback
  const feedbacksBase = useMemo(() => {
    return obtenerPracticasConFeedbackFamilia(todasLasPracticas);
  }, [todasLasPracticas]);

  // Módulos únicos disponibles para los checkboxes
  const modulosDisponibles = useMemo(() => {
    return obtenerModulosDeFeedbacks(feedbacksBase);
  }, [feedbacksBase]);

  // Alternar checkbox de un módulo
  const toggleModulo = (moduloId: string) => {
    setModulosSeleccionados((prev) => {
      if (prev.includes(moduloId)) {
        return prev.filter((id) => id !== moduloId);
      } else {
        return [...prev, moduloId];
      }
    });
  };

  const seleccionarTodosLosModulos = () => {
    setModulosSeleccionados(modulosDisponibles.map((m) => m.id));
  };

  const deseleccionarTodosLosModulos = () => {
    setModulosSeleccionados([]);
  };

  // Cálculo de resultados según el modo activo
  const resultados = useMemo(() => {
    if (modo === 'palabra') {
      return filtrarPorPalabra(feedbacksBase, palabra);
    }
    if (modo === 'modulo') {
      return filtrarPorModulos(feedbacksBase, modulosSeleccionados);
    }
    if (modo === 'fecha') {
      return filtrarPorPeriodoFecha(
        feedbacksBase,
        fechaInicio ? aTextoISO(fechaInicio) : '',
        fechaFin ? aTextoISO(fechaFin) : '',
      );
    }
    return feedbacksBase;
  }, [modo, feedbacksBase, palabra, modulosSeleccionados, fechaInicio, fechaFin]);

  const nombreNino = pacientes.find((p) => p.id === pacienteActual)?.nombre_nino;

  const volver = () => {
    if (router.canGoBack?.()) router.back();
    else router.replace?.('/familia/tareas');
  };

  return (
    <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino ?? null} pacienteId={pacienteActual} onPulsarPestanaActiva={() => router.replace?.('/familia/tareas')}>
      <View style={styles.pantalla}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={volver} style={styles.volver}>
          <Text style={textos.cuerpoSemibold}>← Volver</Text>
        </Pressable>

        <View style={styles.introduccion}>
          <Text accessibilityRole="header" style={esMovil ? textos.tituloMovil : textos.titulo}>
            Buscar feedbacks
          </Text>
          <Text style={textos.cuerpo}>
            {nombreNino
              ? `Encuentra lo que os ha dicho vuestra terapeuta sobre ${nombreNino}: por palabra, por módulo o por fecha.`
              : 'Encuentra lo que os ha dicho vuestra terapeuta: por palabra, por módulo o por fecha.'}
          </Text>
        </View>

        <View style={[styles.columnas, esMovil && styles.columnasMovil]}>
          {/* Filtros */}
          <View style={[styles.columnaFiltros, esMovil && styles.columnaFiltrosMovil]}>
            {/* Selector de paciente (simulación de login; se quitará con el login real). Oculto para la demo: Cmd+Ctrl+T */}
            {mostrarSelector && pacientes.length > 1 && (
              <View style={styles.campoBloque}>
                <Text style={textos.cuerpoSemibold}>Paciente</Text>
                <View style={styles.selector}>
                  <Picker
                    style={styles.picker}
                    selectedValue={pacienteActual}
                    onValueChange={(val) => setPacienteActual(val)}
                  >
                    {pacientes.map((p) => (
                      <Picker.Item key={p.id} label={`${p.nombre_nino} (${p.nombre_familia})`} value={p.id} />
                    ))}
                  </Picker>
                </View>
              </View>
            )}

            {/* Cómo buscar: pestañas como las de «Mis tareas» */}
            <View style={styles.pestanas} accessibilityRole="tablist">
              {MODOS.map(({ clave, texto }) => {
                const activa = modo === clave;
                return (
                  <Pressable
                    key={clave}
                    testID={`tab-${clave}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activa }}
                    style={[styles.pestana, activa && styles.pestanaActiva]}
                    onPress={() => setModo(clave)}
                  >
                    <Text style={activa ? textos.cuerpoSemibold : textos.cuerpo}>{texto}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.tarjeta, esMovil && styles.tarjetaMovil]}>
              {/* 1. Por palabra */}
              {modo === 'palabra' && (
                <View style={styles.bloque}>
                  <Text style={textos.cuerpoGrande}>Búsqueda por palabra clave</Text>
                  <Text style={[textos.cuerpo, styles.secundario]}>
                    Busca en el nombre del módulo, en lo que dijo la terapeuta y en el resumen.
                  </Text>
                  <View style={styles.buscador}>
                    <Image source={require('../../../assets/kairos/almohadilla.svg')} style={styles.icono20} contentFit="contain" />
                    <TextInput
                      testID="input-buscar-palabra"
                      accessibilityLabel="Buscar por palabra"
                      style={[textos.cuerpo, styles.flex, styles.campoBusqueda]}
                      placeholder="Por ejemplo: imitar, pompero, espejo…"
                      placeholderTextColor={colores.grisOscuro}
                      value={palabra}
                      onChangeText={setPalabra}
                      autoCapitalize="none"
                      clearButtonMode="while-editing"
                    />
                  </View>
                  {palabra.trim().length > 0 && <Enlace texto="Limpiar búsqueda" onPress={() => setPalabra('')} />}
                </View>
              )}

              {/* 2. Por módulo */}
              {modo === 'modulo' && (
                <View style={styles.bloque}>
                  <Text style={textos.cuerpoGrande}>Filtrar por módulos</Text>
                  <Text style={[textos.cuerpo, styles.secundario]}>Marca o desmarca los módulos para ver sus feedbacks.</Text>

                  {modulosDisponibles.length === 0 ? (
                    <Text style={[textos.cuerpo, styles.secundario]}>No hay módulos con feedbacks evaluados.</Text>
                  ) : (
                    <>
                      <View style={styles.filaEnlaces}>
                        <Enlace texto="Marcar todos" onPress={seleccionarTodosLosModulos} />
                        <Enlace texto="Desmarcar todos" onPress={deseleccionarTodosLosModulos} />
                      </View>
                      <View style={styles.listaCheckboxes}>
                        {modulosDisponibles.map((mod) => {
                          const seleccionado = modulosSeleccionados.includes(mod.id);
                          return (
                            <Pressable
                              key={mod.id}
                              testID={`checkbox-modulo-${mod.id}`}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: seleccionado }}
                              style={[styles.filaCheckbox, seleccionado && styles.filaCheckboxSeleccionada]}
                              onPress={() => toggleModulo(mod.id)}
                            >
                              <View style={[styles.cajaCheckbox, seleccionado && styles.cajaCheckboxActiva]}>
                                {seleccionado && <Text style={styles.tickCheckbox}>✓</Text>}
                              </View>
                              <Text style={[textos.cuerpo, styles.flex]}>
                                {mod.titulo}{' '}
                                <Text style={styles.contadorModulo}>
                                  ({mod.cantidad} {mod.cantidad === 1 ? 'feedback' : 'feedbacks'})
                                </Text>
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  )}
                </View>
              )}

              {/* 3. Por fecha (periodo) */}
              {modo === 'fecha' && (
                <View style={styles.bloque}>
                  <Text style={textos.cuerpoGrande}>Filtrar por periodo</Text>
                  <Text style={[textos.cuerpo, styles.secundario]}>
                    Elige en el calendario las dos fechas del periodo para ver los feedbacks de esos días.
                  </Text>

                  <View style={styles.filaFechas}>
                    <CampoFecha
                      etiqueta="Desde"
                      testID="campo-fecha-inicio"
                      valor={fechaInicio}
                      abierto={calendarioAbierto === 'inicio'}
                      onPress={() => alternarCalendario('inicio')}
                    />
                    <CampoFecha
                      etiqueta="Hasta"
                      testID="campo-fecha-fin"
                      valor={fechaFin}
                      abierto={calendarioAbierto === 'fin'}
                      onPress={() => alternarCalendario('fin')}
                    />
                  </View>

                  {/* «Desde» no puede pasar de «Hasta»; «Hasta» no puede ser anterior a «Desde»; ninguna es futura */}
                  {calendarioAbierto === 'inicio' && (
                    <View style={styles.calendarioFiltro}>
                      <CalendarioMes
                        key="calendario-inicio"
                        testID="calendario-inicio"
                        valor={fechaInicio}
                        max={fechaFin ?? hoy}
                        onElegir={(f) => {
                          setFechaInicio(f);
                          setCalendarioAbierto(null);
                        }}
                      />
                    </View>
                  )}
                  {calendarioAbierto === 'fin' && (
                    <View style={styles.calendarioFiltro}>
                      <CalendarioMes
                        key="calendario-fin"
                        testID="calendario-fin"
                        valor={fechaFin}
                        marcado={fechaInicio}
                        min={fechaInicio}
                        max={hoy}
                        onElegir={(f) => {
                          setFechaFin(f);
                          setCalendarioAbierto(null);
                        }}
                      />
                    </View>
                  )}

                  <Text style={[textos.micro, styles.secundario]}>
                    Solo se pueden elegir días que ya han pasado. «Hasta» no admite días anteriores a «Desde».
                  </Text>

                  {(fechaInicio !== null || fechaFin !== null) && (
                    <Enlace
                      texto="Limpiar fechas"
                      onPress={() => {
                        setFechaInicio(null);
                        setFechaFin(null);
                        setCalendarioAbierto(null);
                      }}
                    />
                  )}
                </View>
              )}
            </View>
          </View>

          {/* Resultados */}
          <View style={styles.columnaResultados}>
            <Text style={textos.tituloSeccion}>{`Resultados (${resultados.length})`}</Text>

            {cargando ? (
              <ActivityIndicator size="large" color={colores.amarillo} style={styles.cargando} />
            ) : feedbacksBase.length === 0 ? (
              <View style={styles.tarjeta}>
                <Text style={[textos.cuerpo, styles.secundario]}>Todavía no hay ningún feedback evaluado para este paciente.</Text>
              </View>
            ) : resultados.length === 0 ? (
              <View style={styles.tarjeta}>
                <Text style={[textos.cuerpo, styles.secundario]}>
                  No se encontraron feedbacks para el criterio de búsqueda seleccionado.
                </Text>
              </View>
            ) : (
              resultados.map((tarea) => {
                const fechaEval = obtenerFechaEvaluacion(tarea);
                const fechaFormateada = fechaEval ? fechaEval.toLocaleDateString('es-ES') : 'Fecha no disponible';
                const patron = patronDeModuloOAzar(tarea.modulos?.id ?? tarea.id, tarea.modulos?.titulo ?? '');
                return (
                  <View key={tarea.id} style={[styles.tarjeta, esMovil && styles.tarjetaMovil]} testID="tarjeta-resultado-feedback">
                    <View style={styles.filaResultado}>
                      <View style={styles.patron}>
                        <Image source={PATRONES_VECTOR[patron]} style={styles.patron} contentFit="cover" />
                      </View>
                      <View style={styles.textosResultado}>
                        <Text style={textos.cuerpoGrande} numberOfLines={2}>
                          {tarea.modulos?.titulo || 'Módulo asignado'}
                        </Text>
                        <Text style={textos.cuerpo}>{`Evaluado el ${fechaFormateada}`}</Text>
                      </View>
                    </View>
                    {tarea.feedback && <FeedbackDePractica feedback={tarea.feedback} />}
                  </View>
                );
              })
            )}
          </View>
        </View>
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: { gap: 24 },
  volver: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: 12 },
  introduccion: { gap: 12 },
  columnas: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  columnasMovil: { flexDirection: 'column', alignItems: 'stretch' },
  columnaFiltros: { width: 437, gap: 16 },
  columnaFiltrosMovil: { width: '100%' },
  columnaResultados: { flex: 1, gap: 16, width: '100%' },
  campoBloque: { gap: 8 },
  selector: { borderRadius: 8, borderWidth: 1, borderColor: colores.gris, backgroundColor: colores.blanco, overflow: 'hidden' },
  picker: { height: 52, borderWidth: 0, paddingHorizontal: 10, fontFamily: fuentes.regular, fontSize: 14, color: colores.texto } as object,
  pestanas: { flexDirection: 'row', minHeight: 48, borderRadius: 8, overflow: 'hidden', backgroundColor: colores.blanco },
  pestana: { flex: 1, minHeight: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pestanaActiva: { backgroundColor: colores.azul },
  tarjeta: { gap: 16, padding: 24, borderRadius: 16, backgroundColor: colores.blanco },
  tarjetaMovil: { padding: 16 },
  bloque: { gap: 12 },
  secundario: { color: colores.grisOscuro },
  buscador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
  },
  icono20: { width: 20, height: 20 },
  campoBusqueda: { paddingVertical: 14 },
  enlace: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  textoEnlace: { color: colores.verde },
  filaEnlaces: { flexDirection: 'row', gap: 24 },
  listaCheckboxes: { gap: 8 },
  filaCheckbox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colores.fondo,
  },
  filaCheckboxSeleccionada: { backgroundColor: colores.amarilloSuave },
  cajaCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colores.negro,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.blanco,
  },
  cajaCheckboxActiva: { backgroundColor: colores.verde, borderColor: colores.verde },
  tickCheckbox: { fontFamily: fuentes.bold, fontSize: 13, lineHeight: 16, color: colores.blanco },
  contadorModulo: { ...textos.micro, color: colores.textoSecundario },
  filaFechas: { flexDirection: 'row', gap: 12 },
  // El calendario del filtro va sobre fondo gris para que se distinga de la tarjeta blanca
  calendarioFiltro: { borderRadius: 28, backgroundColor: colores.fondo, padding: 4 },
  cargando: { marginVertical: 20 },
  filaResultado: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  patron: { width: 56, height: 56, borderRadius: 10, overflow: 'hidden' },
  textosResultado: { flex: 1, gap: 6 },
});
