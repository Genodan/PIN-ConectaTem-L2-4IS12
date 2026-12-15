import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { obtenerTodosLosPacientes } from '../../services/tareasService';
import {
  PracticaFamilia,
  obtenerPracticasDelPaciente,
  textoEstado,
} from '../../services/panelFamiliaService';
import { FeedbackDePractica } from '../../components/FeedbackDePractica';
import { CalendarioMes, MarcaDia } from '../../components/CalendarioFechas';
import {
  TipoHito,
  hitosPorDia,
  marcasPorDia,
  rangoDeHitos,
} from '../../services/hitosCalendarioService';
import { aTextoISO, formatearFecha, inicioDelDia, textoLargoDeFecha } from '../../services/calendarioService';
import { insigniasPorDia } from '../../services/rachaService';
import { patronDeModuloOAzar } from '../../services/inicioFamiliaService';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import { PATRONES_VECTOR } from '../../components/kairos/BloquesInicioFamilia';
import { ESTILO_ESTADO } from '../../components/kairos/DetallePractica';
import { useEsMovil } from '../../hooks/useEsMovil';
import { colores, textos } from '../../tema/kairos';

// UT 1404 · Calendario de hitos (familia): los días en que el paciente alcanzó un hito
// (práctica «Con feedback») o envió una práctica que espera feedback.

// Colores KAIRÓS de cada marca (los mismos tonos que los estados de las prácticas)
const COLOR_MARCA: Record<TipoHito, string> = {
  feedback: colores.verde,
  enviada: colores.azul,
  vencida: '#D93025', // el mismo rojo que el plazo vencido del calendario del inicio
};
// UT 1449: día en que la familia consiguió una insignia
const COLOR_INSIGNIA = colores.amarillo;

export default function CalendarioHitosScreen() {
  const params = useLocalSearchParams<{ pacienteId?: string }>();
  const router = useRouter();
  const esMovil = useEsMovil();

  const [nombreNino, setNombreNino] = useState<string | null>(null);
  const [pacienteActual, setPacienteActual] = useState<string | null>(params.pacienteId || null);
  const [practicas, setPracticas] = useState<PracticaFamilia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [diaElegido, setDiaElegido] = useState<Date | null>(null);

  const hoy = useMemo(() => inicioDelDia(new Date()), []);

  // Paciente: el que llega por parámetro o, si no, el primero (simulación de sesión, como en «Buscar feedbacks»)
  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const pacientes = await obtenerTodosLosPacientes();
        if (!vigente) return;
        const actual = (pacientes ?? []).find((p: any) => p.id === pacienteActual) ?? (pacienteActual ? null : pacientes?.[0]);
        if (actual) {
          setNombreNino(actual.nombre_nino ?? null);
          if (!pacienteActual) setPacienteActual(actual.id);
        } else if (!pacienteActual) {
          setCargando(false);
        }
      } catch (e) {
        console.error('Error al cargar pacientes:', e);
        if (vigente) {
          setError(true);
          setCargando(false);
        }
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    if (!pacienteActual) return;
    let vigente = true;
    (async () => {
      setCargando(true);
      setError(false);
      try {
        const datos = await obtenerPracticasDelPaciente(pacienteActual);
        if (vigente) setPracticas(datos ?? []);
      } catch (e) {
        console.error('Error al cargar prácticas:', e);
        if (vigente) setError(true);
      } finally {
        if (vigente) setCargando(false);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [pacienteActual]);

  const porDia = useMemo(() => hitosPorDia(practicas, hoy), [practicas, hoy]);
  const rango = useMemo(() => rangoDeHitos(porDia), [porDia]);
  const insignias = useMemo(() => insigniasPorDia(practicas), [practicas]);

  const marcas = useMemo(() => {
    const resultado: Record<string, MarcaDia[]> = {};
    for (const [dia, tipos] of Object.entries(marcasPorDia(porDia))) {
      resultado[dia] = tipos.map((tipo) => ({ id: tipo, color: COLOR_MARCA[tipo] }));
    }
    for (const dia of insignias.keys()) {
      resultado[dia] = [...(resultado[dia] ?? []), { id: 'insignia', color: COLOR_INSIGNIA }];
    }
    return resultado;
  }, [porDia, insignias]);

  // No se navega a meses posteriores al actual ni anteriores al de la primera práctica o insignia
  const min = useMemo(() => {
    const diasInsignia = [...insignias.keys()].map((clave) => {
      const [anio, mes, dia] = clave.split('-').map(Number);
      return new Date(anio, mes - 1, dia).getTime();
    });
    const primero = new Date(Math.min((rango?.primero ?? hoy).getTime(), ...diasInsignia));
    return new Date(primero.getFullYear(), primero.getMonth(), 1);
  }, [rango, hoy, insignias]);
  const max = rango && rango.ultimo.getTime() > hoy.getTime() ? rango.ultimo : hoy;

  const hitosDelDia = diaElegido ? porDia.get(aTextoISO(diaElegido)) ?? [] : [];
  const insigniasDelDia = diaElegido ? insignias.get(aTextoISO(diaElegido)) ?? [] : [];

  const volver = () => {
    if (router.canGoBack?.()) router.back();
    else router.replace?.('/familia/tareas');
  };

  const leyenda: { color: string; texto: string }[] = [
    { color: COLOR_MARCA.feedback, texto: 'Con feedback (hito alcanzado)' },
    { color: COLOR_MARCA.enviada, texto: 'Enviada, a la espera de feedback' },
    { color: COLOR_INSIGNIA, texto: 'Insignia conseguida' },
    { color: COLOR_MARCA.vencida, texto: 'Plazo vencido (no realizada)' },
  ];

  return (
    <PantallaFamilia pestana="tareas" nombreCabecera={nombreNino} pacienteId={pacienteActual} onPulsarPestanaActiva={() => router.replace?.('/familia/tareas')}>
      <View style={styles.pantalla}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={volver} style={styles.volver}>
          <Text style={textos.cuerpoSemibold}>← Volver</Text>
        </Pressable>

        <View style={styles.introduccion}>
          <Text accessibilityRole="header" style={esMovil ? textos.tituloMovil : textos.titulo}>
            Calendario de hitos
          </Text>
          <Text style={textos.cuerpo}>
            {nombreNino
              ? `Los días en que ${nombreNino} alcanzó un hito, envió una práctica o consiguió una insignia.`
              : 'Los días con hitos, prácticas enviadas e insignias.'}
          </Text>
        </View>

        {cargando ? (
          <ActivityIndicator size="large" color={colores.amarillo} style={styles.cargando} />
        ) : error ? (
          <View style={styles.tarjeta}>
            <Text style={[textos.cuerpo, styles.textoError]}>No se han podido cargar las prácticas. Inténtalo de nuevo.</Text>
          </View>
        ) : (
          <View style={[styles.columnas, esMovil && styles.columnasMovil]}>
            {/* Calendario y leyenda */}
            <View style={[styles.columnaCalendario, esMovil && styles.columnaCalendarioMovil]}>
              <CalendarioMes
                key={pacienteActual ?? 'sin-paciente'}
                testID="calendario-hitos"
                valor={diaElegido}
                min={min}
                max={max}
                mesInicial={hoy}
                marcas={marcas}
                onElegir={setDiaElegido}
              />
              <View style={styles.leyenda}>
                {leyenda.map(({ color, texto }) => (
                  <View key={texto} style={styles.itemLeyenda}>
                    <View style={[styles.puntoLeyenda, { backgroundColor: color }]} />
                    <Text style={textos.cuerpo}>{texto}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Lo que pasó el día elegido */}
            <View style={styles.columnaDia}>
              {porDia.size === 0 ? (
                <View style={styles.tarjeta}>
                  <Text testID="texto-sin-hitos" style={[textos.cuerpo, styles.secundario]}>
                    Todavía no hay hitos ni prácticas enviadas para este paciente.
                  </Text>
                </View>
              ) : diaElegido === null ? (
                <View style={styles.tarjeta}>
                  <Text style={[textos.cuerpo, styles.secundario]}>Pulsa un día marcado para ver sus prácticas.</Text>
                </View>
              ) : (
                <View testID="practicas-del-dia" style={styles.listaDia}>
                  <Text style={textos.tituloSeccion}>{`Prácticas del ${textoLargoDeFecha(diaElegido)}`}</Text>
                  {/* UT 1449: insignias conseguidas ese día */}
                  {insigniasDelDia.map((insignia) => (
                    <View key={insignia.clave} style={styles.tarjetaInsignia} testID="tarjeta-dia-insignia">
                      <Text style={textos.cuerpoGrande}>{`Insignia conseguida: ${insignia.titulo}`}</Text>
                      <Text style={textos.cuerpo}>{insignia.descripcion}</Text>
                    </View>
                  ))}
                  {hitosDelDia.length === 0 && insigniasDelDia.length > 0 ? null : hitosDelDia.length === 0 ? (
                    <View style={styles.tarjeta}>
                      <Text testID="texto-dia-sin-practicas" style={[textos.cuerpo, styles.secundario]}>
                        Este día no hay prácticas.
                      </Text>
                    </View>
                  ) : (
                    hitosDelDia.map(({ practica, tipo, fecha }) => {
                      const tituloModulo = practica.modulos?.titulo || 'Módulo asignado';
                      const patron = patronDeModuloOAzar(practica.modulos?.id ?? practica.id, practica.modulos?.titulo ?? '');
                      const tono = ESTILO_ESTADO[tipo === 'feedback' ? 'feedback' : tipo === 'vencida' ? 'vencida' : 'enviada'];
                      return (
                        <View key={practica.id} style={styles.tarjeta} testID="tarjeta-dia-practica">
                          <View style={styles.filaPractica}>
                            <View style={styles.patron}>
                              <Image source={PATRONES_VECTOR[patron]} style={styles.patron} contentFit="cover" />
                            </View>
                            <View style={styles.textosPractica}>
                              <View style={styles.cabeceraPractica}>
                                <Text style={[textos.cuerpoGrande, styles.flex]} numberOfLines={2}>
                                  {tituloModulo}
                                </Text>
                                <View style={[styles.pastilla, { backgroundColor: tono.fondo }]}>
                                  <Text style={[styles.textoPastilla, { color: tono.texto }]}>
                                    {tipo === 'vencida' ? 'Plazo vencido' : textoEstado(practica.estado)}
                                  </Text>
                                </View>
                              </View>
                              <Text style={textos.cuerpo}>
                                {tipo === 'feedback' ? 'Evaluado el ' : tipo === 'vencida' ? 'Plazo vencido el ' : 'Enviada el '}
                                {formatearFecha(fecha)}
                              </Text>
                            </View>
                          </View>
                          {tipo === 'feedback' && practica.feedback ? <FeedbackDePractica feedback={practica.feedback} /> : null}
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </View>
          </View>
        )}
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: { gap: 24 },
  volver: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: 12 },
  introduccion: { gap: 12 },
  cargando: { marginVertical: 20 },
  columnas: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  columnasMovil: { flexDirection: 'column', alignItems: 'stretch' },
  columnaCalendario: { width: 420, gap: 16 },
  columnaCalendarioMovil: { width: '100%' },
  columnaDia: { flex: 1, gap: 16, width: '100%' },
  leyenda: { gap: 10, padding: 20, borderRadius: 24, backgroundColor: colores.blanco },
  itemLeyenda: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  puntoLeyenda: { width: 10, height: 10, borderRadius: 5 },
  listaDia: { gap: 16 },
  tarjeta: { gap: 16, padding: 24, borderRadius: 16, backgroundColor: colores.blanco },
  tarjetaInsignia: { gap: 4, padding: 24, borderRadius: 16, backgroundColor: colores.amarilloSuave },
  filaPractica: { flexDirection: 'row', gap: 16 },
  patron: { width: 56, height: 56, borderRadius: 10, overflow: 'hidden' },
  textosPractica: { flex: 1, gap: 8 },
  cabeceraPractica: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  pastilla: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  textoPastilla: { ...textos.micro, fontSize: 13 },
  secundario: { color: colores.grisOscuro },
  textoError: { color: '#B71C1C' },
});
