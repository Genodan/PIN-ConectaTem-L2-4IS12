import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { colores, textos } from '../../tema/kairos';
import { ZONA_TACTIL_MINIMA } from '../../hooks/useEsMovil';
import { CampanaNotificaciones } from './CampanaNotificaciones';

// Cabecera de la nueva interfaz de familia (Figma: «INICIO - FAMILIA»):
// logo Kairós (lleva al principio de la app), «Espacio Familia», nombre del niño y campana de avisos.
export const CabeceraFamilia = ({ nombre, pacienteId }: { nombre: string | null; pacienteId?: string | null }) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compacto = width < 640;

  const irAlPrincipio = () => {
    if (typeof router.replace === 'function') {
      router.replace('/');
    } else if (typeof router.push === 'function') {
      router.push('/');
    }
  };

  return (
    <View style={[styles.cabecera, compacto && styles.cabeceraCompacta]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Volver al inicio de la aplicación"
        testID="logo-cabecera-familia"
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
        Espacio Familia
      </Text>
      {nombre ? (
        <Text style={textos.cuerpo} numberOfLines={1}>
          {nombre}
        </Text>
      ) : null}
      {/* Campana de notificaciones (UT 1139): mensajes de la terapeuta, tareas y feedbacks nuevos */}
      <CampanaNotificaciones rol="familia" id={pacienteId} />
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
  cabeceraCompacta: {
    paddingLeft: 16,
    paddingRight: 16,
    gap: 12,
  },
  // Zona táctil de 44 px alrededor del logo
  botonLogo: {
    minWidth: ZONA_TACTIL_MINIMA,
    minHeight: ZONA_TACTIL_MINIMA,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  logo: { width: 34, height: 31 },
  espacio: { flex: 1, color: colores.textoSecundario },
});
