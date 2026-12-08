import React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { colores } from '../../tema/kairos';
import { useSesionFamiliaOpcional } from '../../sesion/SesionFamilia';
import { CabeceraFamilia } from './CabeceraFamilia';
import { NavegacionFamilia, PestanaFamilia } from './NavegacionFamilia';

// Marco común de las pantallas de la familia en la interfaz KAIRÓS: cabecera superior,
// contenido con scroll centrado y barra de navegación flotante inferior.
export const PantallaFamilia = ({
  pestana,
  nombreCabecera,
  pacienteId,
  sinPaddingHorizontal = false,
  children,
}: {
  pestana: PestanaFamilia;
  nombreCabecera?: string | null;
  pacienteId?: string | null;
  sinPaddingHorizontal?: boolean;
  children: React.ReactNode;
}) => {
  const sesion = useSesionFamiliaOpcional();
  const { width } = useWindowDimensions();
  const compacto = width < 768;

  const nombreMostrar =
    nombreCabecera ??
    (sesion?.pacienteSeleccionado
      ? [sesion.pacienteSeleccionado.nombre_nino, sesion.pacienteSeleccionado.apellidos]
          .filter(Boolean)
          .join(' ')
      : null);

  const idActual = pacienteId ?? sesion?.pacienteActual ?? null;

  return (
    <View style={styles.pantalla}>
      <CabeceraFamilia nombre={nombreMostrar} pacienteId={idActual} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.contenido,
          compacto && styles.contenidoCompacto,
          sinPaddingHorizontal && styles.sinPaddingHorizontal,
        ]}
      >
        {children}
      </ScrollView>
      <NavegacionFamilia activa={pestana} pacienteId={idActual} />
    </View>
  );
};

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  scroll: { flex: 1 },
  contenido: {
    paddingHorizontal: 40,
    paddingTop: 36,
    paddingBottom: 110,
    width: '100%',
    maxWidth: 1440,
    alignSelf: 'center',
  },
  contenidoCompacto: {
    paddingHorizontal: 16,
    paddingTop: 24,
  },
  sinPaddingHorizontal: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
});
