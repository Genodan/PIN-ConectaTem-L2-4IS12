import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { colores, textos } from '../../tema/kairos';

// Cabecera de la nueva interfaz de familia (Figma: «INICIO - FAMILIA»):
// logo Kairós (lleva al principio de la app), «Espacio Familia», nombre del niño y campana de avisos.
export const CabeceraFamilia = ({ nombre }: { nombre: string | null }) => {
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
      <Text style={[textos.cuerpo, styles.espacio]}>Espacio Familia</Text>
      {nombre ? (
        <Text style={textos.cuerpo} numberOfLines={1}>
          {nombre}
        </Text>
      ) : null}
      <View style={styles.campana}>
        <Image
          source={require('../../../assets/kairos/campana.svg')}
          style={styles.iconoCampana}
          contentFit="contain"
        />
      </View>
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
  botonLogo: {
    padding: 2,
    borderRadius: 6,
  },
  logo: { width: 34, height: 31 },
  espacio: { flex: 1, color: colores.textoSecundario },
  campana: { padding: 8, borderRadius: 999, backgroundColor: colores.blanco },
  iconoCampana: { width: 18.6, height: 20 },
});
