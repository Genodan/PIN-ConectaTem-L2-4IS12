import React, { useRef } from 'react';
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
  onPulsarPestanaActiva,
  children,
}: {
  pestana: PestanaFamilia;
  nombreCabecera?: string | null;
  pacienteId?: string | null;
  sinPaddingHorizontal?: boolean;
  // Qué hacer al pulsar en la barra la pestaña en la que ya se está (además de subir al principio)
  onPulsarPestanaActiva?: () => void;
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

  // Pulsar la pestaña activa lleva al principio de esa sección: lo que diga la pantalla y arriba del todo
  const scrollRef = useRef<ScrollView>(null);
  const alPulsarActiva = () => {
    onPulsarPestanaActiva?.();
    scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };

  return (
    <View style={styles.pantalla}>
      <CabeceraFamilia nombre={nombreMostrar} pacienteId={idActual} />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.contenido,
          compacto && styles.contenidoCompacto,
          sinPaddingHorizontal && styles.sinPaddingHorizontal,
        ]}
      >
        {children}
      </ScrollView>
      <NavegacionFamilia activa={pestana} pacienteId={idActual} onPulsarActiva={alPulsarActiva} />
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
