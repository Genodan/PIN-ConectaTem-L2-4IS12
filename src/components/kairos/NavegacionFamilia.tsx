import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image, ImageSource } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import { useMensajesNoLeidos } from '../../hooks/useMensajesNoLeidos';
import { useNovedadesDePracticas } from '../../hooks/useNovedadesDePracticas';
import { colores, fuentes } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';

export type PestanaFamilia = 'inicio' | 'tareas' | 'terapeuta';

const PESTANAS: { clave: PestanaFamilia; texto: string; ruta: Href; icono: ImageSource }[] = [
  { clave: 'inicio', texto: 'Inicio', ruta: '/familia', icono: require('../../../assets/kairos/nav-inicio.svg') },
  { clave: 'tareas', texto: 'Mis tareas', ruta: '/familia/tareas', icono: require('../../../assets/kairos/nav-practicas.svg') },
  { clave: 'terapeuta', texto: 'Mi terapeuta', ruta: '/familia/mensajes', icono: require('../../../assets/kairos/nav-pacientes.svg') },
];

const PADDING_BARRA = 6;
const GAP_PESTANAS = 6;

// Recordamos la última pestaña activa para que, al cambiar de pantalla, el indicador amarillo
// se deslice suavemente desde la pestaña anterior hasta la nueva.
let ultimoIndiceActivo = 0;

// Barra de navegación flotante inferior de la familia con indicador animado (Figma: «INICIO - FAMILIA»)
export const NavegacionFamilia = ({
  activa,
  pacienteId,
  onPulsarActiva,
}: {
  activa: PestanaFamilia;
  pacienteId?: string | null;
  // Al pulsar la pestaña en la que ya se está (p. ej. «Mis tareas» con una práctica abierta): volver a su inicio
  onPulsarActiva?: () => void;
}) => {
  const router = useRouter();
  // Móvil: barra de ancho completo con el icono encima de su texto, para que quepan todas las pestañas
  const esMovil = useEsMovil();
  // UT 1139: punto en «Mi terapeuta» mientras haya mensajes de la terapeuta sin leer
  const { total: mensajesSinLeer } = useMensajesNoLeidos('familia', pacienteId);
  // UT 1139: punto en «Mis tareas» mientras haya una tarea sin abrir o un feedback sin ver
  const { total: novedadesTareas } = useNovedadesDePracticas('familia', pacienteId);
  const indiceActivo = Math.max(0, PESTANAS.findIndex((p) => p.clave === activa));
  const [anchoBarra, setAnchoBarra] = useState(510);

  const animIndice = useRef(new Animated.Value(ultimoIndiceActivo)).current;

  useEffect(() => {
    if (ultimoIndiceActivo === indiceActivo) {
      animIndice.setValue(indiceActivo);
      return;
    }
    const animacion = Animated.timing(animIndice, {
      toValue: indiceActivo,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animacion.start();
    ultimoIndiceActivo = indiceActivo;
    return () => animacion.stop();
  }, [indiceActivo, animIndice]);

  const anchoUtil = Math.max(0, anchoBarra - PADDING_BARRA * 2 - GAP_PESTANAS * (PESTANAS.length - 1));
  const anchoPestana = anchoUtil / PESTANAS.length;
  const paso = anchoPestana + GAP_PESTANAS;

  const translateX = animIndice.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [0, paso, paso * 2],
  });

  const navegarA = (clave: PestanaFamilia, ruta: Href, nuevoIndice: number) => {
    if (clave === activa) {
      onPulsarActiva?.();
      return;
    }

    Animated.timing(animIndice, {
      toValue: nuevoIndice,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    if (clave === 'terapeuta' && pacienteId) {
      router.replace({ pathname: '/familia/mensajes', params: { pacienteId } });
      return;
    }
    router.replace(ruta);
  };

  return (
    <View style={[styles.contenedor, esMovil && styles.contenedorMovil]} pointerEvents="box-none">
      <View
        style={[styles.barra, esMovil && styles.barraMovil]}
        accessibilityRole="tablist"
        onLayout={(e) => setAnchoBarra(e.nativeEvent.layout.width)}
      >
        {/* Indicador amarillo deslizante */}
        <Animated.View
          pointerEvents="none"
          testID="indicador-navegacion-familia"
          style={[
            styles.indicadorActivo,
            esMovil && styles.indicadorActivoMovil,
            {
              width: anchoPestana,
              transform: [{ translateX }],
            },
          ]}
        />

        {PESTANAS.map(({ clave, texto, ruta, icono }, idx) => {
          const esActiva = clave === activa;
          return (
            <Pressable
              key={clave}
              accessibilityRole="tab"
              accessibilityState={{ selected: esActiva }}
              testID={`pestana-familia-${clave}`}
              accessibilityLabel={
                clave === 'terapeuta' && mensajesSinLeer > 0
                  ? `${texto}, mensajes nuevos`
                  : clave === 'tareas' && novedadesTareas > 0
                    ? `${texto}, novedades`
                    : undefined
              }
              style={[styles.pestana, esMovil && styles.pestanaMovil]}
              onPress={() => navegarA(clave, ruta, idx)}
            >
              <View style={styles.envolturaIcono}>
                <Image source={icono} style={styles.icono} contentFit="contain" />
                {clave === 'terapeuta' && mensajesSinLeer > 0 ? (
                  <View testID="indicador-mensajes-nuevos" style={styles.puntoNuevo} />
                ) : null}
                {clave === 'tareas' && novedadesTareas > 0 ? (
                  <View testID="indicador-novedades-tareas" style={styles.puntoNuevo} />
                ) : null}
              </View>
              <Text style={[styles.texto, esMovil && styles.textoMovil, esActiva && styles.textoActivo]} numberOfLines={1}>
                {texto}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center' },
  contenedorMovil: { bottom: 12, paddingHorizontal: 16 },
  barraMovil: { width: '100%', maxWidth: '100%', height: 64 },
  indicadorActivoMovil: { height: 52 },
  pestanaMovil: { height: 52, flexDirection: 'column', gap: 2, paddingHorizontal: 2 },
  textoMovil: { fontSize: 11, lineHeight: 14 },
  barra: {
    width: 510,
    maxWidth: '95%',
    height: 60,
    flexDirection: 'row',
    gap: GAP_PESTANAS,
    padding: PADDING_BARRA,
    borderRadius: 16,
    backgroundColor: colores.blanco,
    shadowColor: '#172D26',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    position: 'relative',
  },
  indicadorActivo: {
    position: 'absolute',
    top: PADDING_BARRA,
    left: PADDING_BARRA,
    height: 48,
    borderRadius: 11,
    backgroundColor: colores.amarillo,
  },
  pestana: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    paddingHorizontal: 8,
    zIndex: 1,
  },
  envolturaIcono: { width: 18, height: 18 },
  icono: { width: 18, height: 18 },
  puntoNuevo: {
    position: 'absolute',
    top: -4,
    right: -5,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colores.naranja,
    borderWidth: 1.5,
    borderColor: colores.blanco,
  },
  texto: { fontFamily: fuentes.navRegular, fontSize: 14, lineHeight: 20, color: '#000' },
  textoActivo: { fontFamily: fuentes.navSemibold },
});
