import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { colores } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';
import { useSesionTerapeuta } from '../../sesion/SesionTerapeuta';
import { CabeceraTerapeuta } from './CabeceraTerapeuta';
import { NavegacionTerapeuta, PestanaTerapeuta } from './NavegacionTerapeuta';

// Marco común de las pantallas de la terapeuta en la nueva interfaz: cabecera, contenido con scroll
// y barra de navegación flotante abajo.
export const PantallaTerapeuta = ({ pestana, children }: { pestana: PestanaTerapeuta; children: React.ReactNode }) => {
  const { nombreActual, terapeutaActual } = useSesionTerapeuta();
  const esMovil = useEsMovil();

  return (
    <View style={styles.pantalla}>
      <CabeceraTerapeuta nombre={nombreActual} terapeutaId={terapeutaActual} />
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.contenido, esMovil && styles.contenidoMovil]}>
        {children}
      </ScrollView>
      <NavegacionTerapeuta activa={pestana} terapeutaId={terapeutaActual} />
    </View>
  );
};

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  scroll: { flex: 1 },
  // Hueco abajo para que la barra flotante no tape el final del contenido
  contenido: { paddingHorizontal: 40, paddingTop: 64, paddingBottom: 110, width: '100%', maxWidth: 1440, alignSelf: 'center' },
  // Móvil: márgenes de 16 px, como en los mockups
  contenidoMovil: { paddingHorizontal: 16, paddingTop: 24 },
});
