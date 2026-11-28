import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { colores, textos } from '../../tema/kairos';

// Cabecera de la nueva interfaz (Figma: «Cabecera Terapeuta»): logo (lleva al inicio de la app), «Espacio terapeuta», nombre y campana.
export const CabeceraTerapeuta = ({ nombre }: { nombre: string | null }) => {
  const router = useRouter();

  const irAlPrincipio = () => {
    if (typeof router.replace === 'function') {
      router.replace('/');
    } else if (typeof router.push === 'function') {
      router.push('/');
    }
  };

  return (
    <View style={styles.cabecera}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Volver al inicio de la aplicación"
        testID="logo-cabecera-terapeuta"
        onPress={irAlPrincipio}
        hitSlop={8}
      >
        <Image
          source={require('../../../assets/kairos/logo-cabecera.png')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="KAIRÓS"
        />
      </Pressable>
      <Text style={[textos.cuerpo, styles.espacio]}>Espacio terapeuta</Text>
      {nombre ? <Text style={textos.cuerpo}>{nombre}</Text> : null}
      {/* Campana de avisos: de momento solo visual (los mensajes se dejan para más adelante) */}
      <View style={styles.campana}>
        <Image source={require('../../../assets/kairos/campana.svg')} style={styles.iconoCampana} contentFit="contain" />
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
  logo: { width: 34, height: 31 },
  espacio: { flex: 1, color: colores.textoSecundario },
  campana: { padding: 8, borderRadius: 999, backgroundColor: colores.blanco },
  iconoCampana: { width: 18.6, height: 20 },
});
