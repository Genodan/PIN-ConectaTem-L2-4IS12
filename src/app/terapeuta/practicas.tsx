import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PantallaTerapeuta } from '../../components/kairos/PantallaTerapeuta';
import { GestionModulosKairos } from '../../components/kairos/GestionModulosKairos';
import { useSesionTerapeuta } from '../../sesion/SesionTerapeuta';
import { colores, textos } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';

// Pestaña «Prácticas» (interfaz KAIRÓS): creación y edición de módulos personalizados
// con objetivo, ideas de materiales y vista previa del vídeo guía (enlace o archivo).
export default function PracticasTerapeuta() {
  const { terapeutaActual, alCambiarDatos } = useSesionTerapeuta();
  const esMovil = useEsMovil();

  return (
    <PantallaTerapeuta pestana="practicas">
      <View style={styles.cabecera}>
        <Text style={esMovil ? textos.tituloMovil : textos.titulo}>Prepara el siguiente módulo</Text>
        <Text style={styles.subtitulo}>
          Crea o edita módulos personalizados con objetivo, ideas de materiales y vídeo guía de apoyo.
        </Text>
      </View>

      {!terapeutaActual ? (
        <Text style={textos.cuerpo}>Elige quién eres en «Inicio».</Text>
      ) : (
        <GestionModulosKairos
          terapeutaIdActual={terapeutaActual}
          onModuloCambiado={alCambiarDatos}
        />
      )}
    </PantallaTerapeuta>
  );
}

const styles = StyleSheet.create({
  cabecera: { gap: 6, marginBottom: 28 },
  subtitulo: { ...textos.cuerpo, color: colores.textoSecundario },
});
