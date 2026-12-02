import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image, ImageSource } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import { colores, fuentes } from '../../tema/kairos';

export type PestanaTerapeuta = 'inicio' | 'pacientes' | 'practicas' | 'evidencias';

const PESTANAS: { clave: PestanaTerapeuta; texto: string; ruta: Href; icono: ImageSource }[] = [
  { clave: 'inicio', texto: 'Inicio', ruta: '/terapeuta', icono: require('../../../assets/kairos/nav-inicio.svg') },
  { clave: 'pacientes', texto: 'Pacientes', ruta: '/terapeuta/pacientes', icono: require('../../../assets/kairos/nav-pacientes.svg') },
  { clave: 'practicas', texto: 'Módulos', ruta: '/terapeuta/practicas', icono: require('../../../assets/kairos/nav-practicas.svg') },
  { clave: 'evidencias', texto: 'Evidencias', ruta: '/terapeuta/evidencias', icono: require('../../../assets/kairos/nav-evidencias.svg') },
];

const PADDING_BARRA = 6;
const GAP_PESTANAS = 6;

// Recordamos la última pestaña activa para deslizar suavemente el indicador amarillo al cambiar de pantalla.
let ultimoIndiceActivo = 0;

// Barra de navegación flotante con animación deslizante (Figma: «Navegación flotante · Desktop · Terapeuta»)
export const NavegacionTerapeuta = ({ activa }: { activa: PestanaTerapeuta }) => {
  const router = useRouter();
  const indiceActivo = Math.max(0, PESTANAS.findIndex((p) => p.clave === activa));
  const [anchoBarra, setAnchoBarra] = useState(640);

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
    inputRange: [0, 1, 2, 3],
    outputRange: [0, paso, paso * 2, paso * 3],
  });

  const navegarA = (clave: PestanaTerapeuta, ruta: Href, nuevoIndice: number) => {
    if (clave === activa) return;

    Animated.timing(animIndice, {
      toValue: nuevoIndice,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    router.replace(ruta);
  };

  return (
    <View style={styles.contenedor} pointerEvents="box-none">
      <View
        style={styles.barra}
        accessibilityRole="tablist"
        onLayout={(e) => setAnchoBarra(e.nativeEvent.layout.width)}
      >
        {/* Indicador amarillo deslizante */}
        <Animated.View
          pointerEvents="none"
          testID="indicador-navegacion-terapeuta"
          style={[
            styles.indicadorActivo,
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
              testID={`pestana-${clave}`}
              style={styles.pestana}
              onPress={() => navegarA(clave, ruta, idx)}
            >
              <Image source={icono} style={styles.icono} contentFit="contain" />
              <Text style={[styles.texto, esActiva && styles.textoActivo]}>{texto}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center' },
  barra: {
    width: 640,
    maxWidth: '95%',
    height: 60,
    flexDirection: 'row',
    gap: GAP_PESTANAS,
    padding: PADDING_BARRA,
    borderRadius: 16,
    backgroundColor: colores.blanco,
    shadowColor: '#172D26',
    shadowOpacity: 0.16,
    shadowRadius: 6,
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
    zIndex: 1,
  },
  icono: { width: 18, height: 18 },
  texto: { fontFamily: fuentes.navRegular, fontSize: 14, lineHeight: 20, color: '#000' },
  textoActivo: { fontFamily: fuentes.navSemibold },
});
