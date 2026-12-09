import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { PantallaTerapeuta } from '../../components/kairos/PantallaTerapeuta';
import { BarraFiltros } from '../../components/kairos/Comunes';
import { PestanasEvidencias, TarjetaEvidenciaBandeja } from '../../components/kairos/BandejaEvidencias';
import { RevisionEvidencia } from '../../components/kairos/RevisionEvidencia';
import { useSesionTerapeuta } from '../../sesion/SesionTerapeuta';
import { EstadoEvidencia, Evidencia, filtrarEvidencias, obtenerBandejaEvidencias } from '../../services/evidenciasService';
import { marcarEntregaVistaPorLaTerapeuta, suscribirseANovedades } from '../../services/novedadesService';
import { colores, textos } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';

// Nueva interfaz (KAIRÓS) · Pestaña «Evidencias» (Figma: «CORREGIR PRÁCTICAS - TERAPEUTA», versión de escritorio).
// A la izquierda, la bandeja con las prácticas que han enviado las familias; a la derecha, la elegida para revisarla.

const textoDeError = (e: unknown) => (e instanceof Error ? e.message : 'Error desconocido');

export default function EvidenciasTerapeuta() {
  // «?tarea=…»: se llega desde una tarjeta de «Evidencia por revisar» del inicio
  const { tarea: tareaDeRuta } = useLocalSearchParams<{ tarea?: string }>();
  const { terapeutaActual, datosVersion, alCambiarDatos } = useSesionTerapeuta();
  const esMovil = useEsMovil(); // UT 1797: en el móvil, una sola columna

  const [lista, setLista] = useState<Evidencia[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [pestana, setPestana] = useState<EstadoEvidencia>('por-revisar');
  const [elegidos, setElegidos] = useState<Record<EstadoEvidencia, string | null>>({ 'por-revisar': null, revisada: null });
  const [aviso, setAviso] = useState<string | null>(null);

  // silenciosa: recarga sin el indicador de carga, para no perder lo que se esté escribiendo
  const cargar = useCallback(
    async ({ silenciosa = false }: { silenciosa?: boolean } = {}) => {
      if (!terapeutaActual) return;
      if (!silenciosa) setCargando(true);
      try {
        setLista(await obtenerBandejaEvidencias(terapeutaActual));
        setError(null);
      } catch (e) {
        if (!silenciosa) setError(textoDeError(e));
      } finally {
        if (!silenciosa) setCargando(false);
      }
    },
    [terapeutaActual],
  );

  useEffect(() => {
    cargar();
  }, [cargar, datosVersion]);

  // UT 1139: si una familia envía una práctica con la bandeja abierta, aparece sin recargar la pantalla
  useEffect(() => {
    if (!terapeutaActual) return;
    return suscribirseANovedades('terapeuta_id', terapeutaActual, () => cargar({ silenciosa: true }));
  }, [terapeutaActual, cargar]);

  // Si se llega desde el inicio con una práctica concreta, se abre esa
  useEffect(() => {
    if (!tareaDeRuta) return;
    const desdeRuta = lista.find((e) => e.id === tareaDeRuta);
    if (!desdeRuta) return;
    setPestana(desdeRuta.estado);
    setElegidos((el) => ({ ...el, [desdeRuta.estado]: desdeRuta.id }));
  }, [tareaDeRuta, lista]);

  const porRevisar = useMemo(() => lista.filter((e) => e.estado === 'por-revisar'), [lista]);
  const revisadas = useMemo(() => lista.filter((e) => e.estado === 'revisada'), [lista]);
  const deLaPestana = pestana === 'por-revisar' ? porRevisar : revisadas;
  const visibles = useMemo(() => filtrarEvidencias(deLaPestana, busqueda), [deLaPestana, busqueda]);

  // La elegida en esta pestaña; si no hay ninguna (o ya no está), la primera de la lista
  const elegida = visibles.find((e) => e.id === elegidos[pestana]) ?? visibles[0] ?? null;

  // UT 1139: abrir una entrega es verla: deja de contar como nueva
  useEffect(() => {
    if (!elegida?.nueva) return;
    const id = elegida.id;
    marcarEntregaVistaPorLaTerapeuta(id)
      .then(() => setLista((l) => l.map((e) => (e.id === id ? { ...e, nueva: false } : e))))
      .catch((e) => console.error(textoDeError(e)));
  }, [elegida?.id, elegida?.nueva]);

  const elegir = (id: string) => {
    setAviso(null);
    setElegidos((el) => ({ ...el, [pestana]: id }));
  };

  const alEnviar = () => {
    if (!elegida) return;
    const enviada = elegida;
    setAviso(`Feedback enviado a la familia de ${enviada.nino}. La práctica pasa a «Revisadas».`);
    // Se pasa a la siguiente por revisar
    const siguiente = porRevisar.find((e) => e.id !== enviada.id) ?? null;
    setElegidos((el) => ({ ...el, 'por-revisar': siguiente?.id ?? null, revisada: enviada.id }));
    alCambiarDatos(); // recarga la bandeja aquí y los datos del inicio
  };

  return (
    <PantallaTerapeuta pestana="evidencias">
      <View style={[estilos.cabecera, esMovil && estilos.cabeceraMovil]}>
        <View style={[estilos.introduccion, esMovil && estilos.introduccionMovil]}>
          <Text style={esMovil ? textos.tituloMovil : textos.titulo}>Bandeja de evidencias</Text>
          <Text style={textos.cuerpo}>Una observación útil hoy puede facilitar la práctica de mañana.</Text>
        </View>
        <BarraFiltros busqueda={busqueda} onBuscar={setBusqueda} />
      </View>

      {!terapeutaActual ? (
        <Text style={textos.cuerpo}>Elige quién eres en «Inicio».</Text>
      ) : (
        <View style={[estilos.columnas, esMovil && estilos.columnasMovil]}>
          <View style={[estilos.bandeja, esMovil && estilos.bandejaMovil]}>
            <PestanasEvidencias
              activa={pestana}
              porRevisar={porRevisar.length}
              revisadas={revisadas.length}
              onCambiar={(p) => {
                setPestana(p);
                setAviso(null);
              }}
            />
            {aviso ? (
              <View style={estilos.aviso} testID="aviso-feedback-enviado">
                <Text style={textos.cuerpo}>{aviso}</Text>
              </View>
            ) : null}
            {cargando && lista.length === 0 ? (
              <ActivityIndicator size="large" color={colores.amarillo} />
            ) : error ? (
              <Text style={textos.cuerpo}>{error}</Text>
            ) : deLaPestana.length === 0 ? (
              <Text style={textos.cuerpo}>
                {pestana === 'por-revisar' ? 'No hay prácticas por revisar. ¡Todo al día!' : 'Todavía no has revisado ninguna práctica.'}
              </Text>
            ) : visibles.length === 0 ? (
              <Text style={textos.cuerpo}>Ninguna práctica coincide con la búsqueda.</Text>
            ) : (
              <View style={estilos.tarjetas}>
                {visibles.map((e) => (
                  <TarjetaEvidenciaBandeja key={e.id} evidencia={e} seleccionada={e.id === elegida?.id} onPress={() => elegir(e.id)} />
                ))}
              </View>
            )}
          </View>

          <View style={esMovil ? undefined : estilos.flex}>
            {elegida ? <RevisionEvidencia key={elegida.id} evidencia={elegida} onEnviado={alEnviar} /> : null}
          </View>
        </View>
      )}
    </PantallaTerapeuta>
  );
}

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  cabecera: { gap: 40, marginBottom: 40 },
  introduccion: { gap: 12 },
  columnas: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  bandeja: { width: 437, gap: 24 },
  tarjetas: { gap: 16 },
  aviso: { padding: 16, borderRadius: 12, backgroundColor: colores.amarilloSuave },
  // Móvil (UT 1797): la bandeja arriba y la práctica elegida debajo, a todo el ancho
  cabeceraMovil: { gap: 16, marginBottom: 24 },
  introduccionMovil: { gap: 8 },
  columnasMovil: { flexDirection: 'column', alignItems: 'stretch' },
  bandejaMovil: { width: '100%' },
});
