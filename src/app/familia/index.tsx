import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useRouter } from 'expo-router';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import {
  AgendaFamilia,
  AvisoUltimoDia,
  BannerParaHacerHoy,
  CarruselMisModulos,
  ListaMisTareas,
  TarjetasResumenFamilia,
} from '../../components/kairos/BloquesInicioFamilia';
import { useSesionFamiliaOpcional } from '../../sesion/SesionFamilia';
import { obtenerTodosLosPacientes } from '../../services/tareasService';
import { PracticaFamilia, obtenerPracticasDelPaciente } from '../../services/panelFamiliaService';
import {
  InfoExtraPaciente,
  construirResumenInicioFamilia,
  obtenerInfoExtraPaciente,
} from '../../services/inicioFamiliaService';
import { colores, textos } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';
import { useSelectorSimulado } from '../../hooks/useSelectorSimulado';

// Nueva interfaz (KAIRÓS) · Inicio de la familia (Figma: «INICIO - FAMILIA»).
// El panel anterior de prácticas vive ahora en la pestaña «Mis tareas» (/familia/tareas)
// y la mensajería con la terapeuta en «Mi terapeuta» (/familia/mensajes).
export default function InicioFamilia() {
  const router = useRouter();
  const sesion = useSesionFamiliaOpcional();
  const esMovil = useEsMovil();
  const mostrarSelector = useSelectorSimulado(); // oculto: Cmd+Ctrl+T lo muestra u oculta
  const { width } = useWindowDimensions();
  const esEscritorio = width >= 960;

  // Fallback local si la pantalla se monta en una prueba sin SesionFamiliaProvider
  const [pacientesLocal, setPacientesLocal] = useState<any[]>([]);
  const [pacienteLocal, setPacienteLocal] = useState<string | null>(null);
  const [cargandoLocal, setCargandoLocal] = useState(!sesion);

  const pacientes = sesion ? sesion.pacientes : pacientesLocal;
  const pacienteActual = sesion ? sesion.pacienteActual : pacienteLocal;
  const elegirPaciente = sesion ? sesion.elegirPaciente : setPacienteLocal;
  const cargandoPacientes = sesion ? sesion.cargando : cargandoLocal;

  const [practicas, setPracticas] = useState<PracticaFamilia[]>([]);
  const [cargandoDatos, setCargandoDatos] = useState(false);
  const [errorDatos, setErrorDatos] = useState<string | null>(null);
  const [infoExtra, setInfoExtra] = useState<InfoExtraPaciente>({
    nombreCompleto: null,
    nombreTerapeuta: null,
  });

  useEffect(() => {
    if (sesion) return;
    let activo = true;
    obtenerTodosLosPacientes()
      .then((datos) => {
        if (!activo) return;
        const lista = datos ?? [];
        setPacientesLocal(lista);
        if (lista.length > 0) setPacienteLocal(lista[0].id);
      })
      .catch(() => {})
      .finally(() => activo && setCargandoLocal(false));
    return () => {
      activo = false;
    };
  }, [sesion]);

  useEffect(() => {
    if (!pacienteActual) return;
    let activo = true;
    setCargandoDatos(true);
    setErrorDatos(null);

    Promise.all([
      obtenerPracticasDelPaciente(pacienteActual),
      obtenerInfoExtraPaciente(pacienteActual),
    ])
      .then(([listaPracticas, extra]) => {
        if (!activo) return;
        setPracticas(listaPracticas ?? []);
        setInfoExtra(extra);
      })
      .catch((e) => {
        if (!activo) return;
        setErrorDatos(e instanceof Error ? e.message : 'Error al cargar las prácticas');
        setPracticas([]);
      })
      .finally(() => activo && setCargandoDatos(false));

    return () => {
      activo = false;
    };
  }, [pacienteActual]);

  const resumen = useMemo(() => construirResumenInicioFamilia(practicas), [practicas]);

  const pacienteObj = pacientes.find((p) => p.id === pacienteActual);
  const nombreNino = pacienteObj?.nombre_nino ?? null;
  const nombreCabecera = infoExtra.nombreCompleto ?? nombreNino;

  const abrirTareas = (params?: { tareaId?: string; moduloId?: string }) => {
    if (params?.tareaId || params?.moduloId) {
      router.replace({ pathname: '/familia/tareas', params });
      return;
    }
    router.replace('/familia/tareas');
  };

  const abrirCalendario = () => {
    router.push({
      pathname: '/familia/calendario',
      params: { pacienteId: pacienteActual ?? '' },
    });
  };

  return (
    <PantallaFamilia pestana="inicio" nombreCabecera={nombreCabecera} pacienteId={pacienteActual}>
      <View style={styles.pagina}>
        {/* Selector de familia simulado (como en el inicio de la terapeuta). Oculto para la demo: Cmd+Ctrl+T */}
        {mostrarSelector ? (
        <View style={styles.loginContainer}>
          <Text style={styles.tituloLogin}>¿Qué familia eres? (Simulación de Login)</Text>
          {cargandoPacientes ? (
            <ActivityIndicator size="small" color="#0050b3" />
          ) : pacientes.length === 0 ? (
            <Text style={styles.textoVacio}>No hay familias disponibles en la base de datos.</Text>
          ) : (
            <View style={styles.pickerContainer}>
              <Picker style={{ height: 44 }}
                testID="picker-familia-inicio"
                selectedValue={pacienteActual}
                onValueChange={(valor) => valor && elegirPaciente(valor)}
              >
                {pacientes.map((p) => (
                  <Picker.Item
                    key={p.id}
                    label={`${p.nombre_nino} (${p.nombre_familia})`}
                    value={p.id}
                  />
                ))}
              </Picker>
            </View>
          )}
        </View>
        ) : null}

        {/* Saludo principal */}
        <View style={styles.saludo}>
          <Text style={esMovil ? textos.tituloMovil : textos.titulo}>Hola, familia</Text>
          <Text style={styles.subtituloSaludo}>
            {nombreNino ? `Hoy damos un paso más con ${nombreNino}.` : 'Hoy damos un paso más juntos.'}
          </Text>
        </View>

        {errorDatos ? <Text style={styles.error}>{errorDatos}</Text> : null}

        {cargandoDatos ? (
          <ActivityIndicator size="large" color={colores.amarillo} style={{ marginVertical: 32 }} />
        ) : (
          <View style={styles.contenidoPrincipal}>
            {/* Recordatorio visible cuando hoy es el último día para realizar alguna tarea */}
            <AvisoUltimoDia
              tareas={resumen.tareasUltimoDia}
              onAbrirTarea={(tareaId) => abrirTareas({ tareaId })}
            />

            {/* Banner destacado «Para hacer hoy» */}
            <BannerParaHacerHoy
              tarea={resumen.destacada}
              numeroOrden={1}
              nombreTerapeuta={infoExtra.nombreTerapeuta}
              onContinuar={(tareaId) => abrirTareas(tareaId ? { tareaId } : undefined)}
            />

            {/* Bloque central de 2 columnas: izquierda (métricas + Mis tareas), derecha (calendario + Tu semana) */}
            <View style={[styles.columnas, !esEscritorio && styles.columnasApiladas]}>
              <View style={styles.columnaIzquierda}>
                <TarjetasResumenFamilia
                  completadas={resumen.completadas}
                  pendientes={resumen.pendientes}
                  logros={resumen.logros}
                />

                <ListaMisTareas
                  tareas={resumen.tareasRecientes}
                  onVerTodas={() => abrirTareas()}
                  onVerTarea={(tareaId) => abrirTareas({ tareaId })}
                />
              </View>

              <View style={[styles.columnaDerecha, !esEscritorio && styles.columnaDerechaMovil]}>
                <AgendaFamilia
                  practicas={practicas}
                  pendientesOrdenadas={resumen.pendientesOrdenadas}
                  onAbrirCalendario={abrirCalendario}
                  onAbrirTarea={(tareaId) => abrirTareas({ tareaId })}
                />
              </View>
            </View>

            {/* Sección inferior «Mis módulos» */}
            <CarruselMisModulos
              modulos={resumen.modulos}
              onElegirModulo={(moduloId) => abrirTareas({ moduloId })}
            />
          </View>
        )}
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  pagina: {
    gap: 28,
  },
  loginContainer: {
    padding: 16,
    backgroundColor: '#e6f7ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#91d5ff',
  },
  tituloLogin: { fontSize: 14, fontWeight: 'bold', marginBottom: 10, color: '#0050b3' },
  pickerContainer: { borderWidth: 1, borderColor: '#ccc', borderRadius: 5, backgroundColor: '#fff' },
  textoVacio: { fontStyle: 'italic', color: '#666' },
  saludo: {
    gap: 6,
  },
  subtituloSaludo: {
    ...textos.cuerpo,
    color: colores.textoSecundario,
  },
  error: {
    ...textos.cuerpo,
    color: colores.rojo,
  },
  contenidoPrincipal: {
    gap: 28,
  },
  columnas: {
    flexDirection: 'row',
    gap: 24,
    alignItems: 'flex-start',
  },
  columnasApiladas: {
    flexDirection: 'column',
  },
  columnaIzquierda: {
    flex: 1,
    width: '100%',
    gap: 24,
  },
  columnaDerecha: {
    width: 356,
  },
  columnaDerechaMovil: {
    width: '100%',
  },
});
