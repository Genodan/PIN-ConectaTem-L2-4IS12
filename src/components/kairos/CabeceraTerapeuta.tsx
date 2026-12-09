import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { colores, textos } from '../../tema/kairos';
import { ZONA_TACTIL_MINIMA, useEsMovil } from '../../hooks/useEsMovil';
import { CampanaNotificaciones } from './CampanaNotificaciones';

// Cabecera de la nueva interfaz (Figma: «Cabecera Terapeuta»): logo (lleva al inicio de la app), «Espacio terapeuta», nombre y campana.
export const CabeceraTerapeuta = ({ nombre, terapeutaId }: { nombre: string | null; terapeutaId?: string | null }) => {
  const router = useRouter();
  const esMovil = useEsMovil();

  const irAlPrincipio = () => {
    if (typeof router.replace === 'function') {
      router.replace('/');
    } else if (typeof router.push === 'function') {
      router.push('/');
    }
  };

  return (
    <View style={[styles.cabecera, esMovil && styles.cabeceraMovil]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Volver al inicio de la aplicación"
        testID="logo-cabecera-terapeuta"
        onPress={irAlPrincipio}
        hitSlop={8}
        style={styles.botonLogo}
      >
        <Image
          source={require('../../../assets/kairos/logo-cabecera.png')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="KAIRÓS"
        />
      </Pressable>
      <Text style={[textos.cuerpo, styles.espacio]} numberOfLines={1}>
        Espacio terapeuta
      </Text>
      {nombre ? (
        <Text style={[textos.cuerpo, styles.nombre]} numberOfLines={1}>
          {nombre}
        </Text>
      ) : null}
      {/* Campana de notificaciones (UT 1139): mensajes de las familias y entregas sin abrir */}
      <CampanaNotificaciones rol="terapeuta" id={terapeutaId} />
    </View>
  );
};

const styles = StyleSheet.create({
  cabecera: {
    height: 63,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    paddingLeft: 50,
    paddingRight: 56,
    backgroundColor: colores.blanco,
    borderBottomWidth: 1,
    borderBottomColor: colores.bordeCabecera,
  },
  cabeceraMovil: { paddingLeft: 16, paddingRight: 16, gap: 12 },
  // Zona táctil de 44 px alrededor del logo
  botonLogo: { minWidth: ZONA_TACTIL_MINIMA, minHeight: ZONA_TACTIL_MINIMA, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 34, height: 31 },
  nombre: { flexShrink: 1 },
  espacio: { flex: 1, color: colores.textoSecundario },
});
