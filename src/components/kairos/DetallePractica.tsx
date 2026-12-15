import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colores, textos } from '../../tema/kairos';

// UT 1764 · Pantalla de una práctica de la familia (Figma: «Ejercicio - familia»).
// Izquierda: la tarjeta amarilla con el material de la actividad. Derecha: el panel con las pestañas
// «Tarea» (adjuntar o grabar el vídeo y enviarlo) y «Feedback» (lo que dice la terapeuta).
// Solo se ocupa del marco y de las pestañas: el contenido de cada zona lo pone quien la usa.

export type PestanaPractica = 'tarea' | 'feedback';
export type TonoEstado = 'pendiente' | 'enviada' | 'feedback' | 'vencida';

// Estados diferenciados por color y por texto (nunca solo por color)
export const ESTILO_ESTADO: Record<TonoEstado, { fondo: string; texto: string }> = {
  pendiente: { fondo: colores.blanco, texto: colores.negro },
  enviada: { fondo: colores.azul, texto: colores.negro },
  feedback: { fondo: colores.verdeOscuro, texto: colores.blanco },
  vencida: { fondo: '#FDECEA', texto: '#B71C1C' },
};

// Por debajo de este ancho las dos zonas van una debajo de otra (la versión de móvil es la UT 1797)
const ANCHO_DOS_COLUMNAS = 900;

export const DetallePractica = ({
  titulo,
  subtitulo,
  textoEstado,
  tonoEstado,
  feedbackNuevo,
  onVolver,
  material,
  tarea,
  feedback,
  pestanaInicial = 'tarea',
}: {
  titulo: string;
  subtitulo?: string;
  textoEstado: string;
  tonoEstado: TonoEstado;
  // Hay feedback que la familia todavía no ha abierto: se marca en la pestaña hasta que la abre
  feedbackNuevo: boolean;
  onVolver: () => void;
  material: React.ReactNode;
  tarea: React.ReactNode;
  feedback: React.ReactNode;
  // Desde «Último feedback» de «Mis tareas» se abre directamente en «Feedback»
  pestanaInicial?: PestanaPractica;
}) => {
  const { width } = useWindowDimensions();
  const dosColumnas = width >= ANCHO_DOS_COLUMNAS;
  const [pestana, setPestana] = useState<PestanaPractica>(pestanaInicial);
  const [feedbackVisto, setFeedbackVisto] = useState(pestanaInicial === 'feedback');

  const mostrarIndicador = feedbackNuevo && !feedbackVisto;
  const estadoEstilo = ESTILO_ESTADO[tonoEstado];

  const elegir = (nueva: PestanaPractica) => {
    setPestana(nueva);
    if (nueva === 'feedback') setFeedbackVisto(true);
  };

  return (
    <View testID="detalle-practica" style={estilos.pantalla}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Volver a Mis tareas"
        testID="volver-a-mis-tareas"
        onPress={onVolver}
        style={estilos.volver}
      >
        <Text style={textos.cuerpoSemibold}>← Mis tareas</Text>
      </Pressable>

      <Text accessibilityRole="header" style={[estilos.titulo, !dosColumnas && estilos.tituloCompacto]}>
        {titulo}
      </Text>

      <View style={[estilos.columnas, dosColumnas && estilos.columnasEnFila]}>
        {/* Material de la actividad */}
        <View style={[estilos.tarjetaAmarilla, dosColumnas && estilos.columnaMaterial]}>
          <View style={estilos.cabeceraAmarilla}>
            <View
              testID="estado-practica"
              style={[estilos.etiqueta, { backgroundColor: estadoEstilo.fondo }]}
            >
              <Text style={[textos.microSemibold, { color: estadoEstilo.texto }]}>{textoEstado}</Text>
            </View>
          </View>
          <View style={estilos.interior}>
            {subtitulo ? <Text style={textos.micro}>{subtitulo}</Text> : null}
            <Text style={textos.tituloSeccion}>Material de la actividad</Text>
            {material}
          </View>
        </View>

        {/* Pestañas «Tarea» y «Feedback» */}
        <View style={[estilos.tarjetaBlanca, dosColumnas && estilos.columnaTarea]}>
          <View style={estilos.pestanas} accessibilityRole="tablist">
            <Pestana
              testID="pestana-practica-tarea"
              texto="Tarea"
              activa={pestana === 'tarea'}
              onPress={() => elegir('tarea')}
            />
            <Pestana
              testID="pestana-practica-feedback"
              texto="Feedback"
              activa={pestana === 'feedback'}
              indicador={mostrarIndicador}
              onPress={() => elegir('feedback')}
            />
          </View>
          <View style={estilos.contenidoPestana}>{pestana === 'tarea' ? tarea : feedback}</View>
        </View>
      </View>
    </View>
  );
};

const Pestana = ({
  texto,
  activa,
  indicador,
  onPress,
  testID,
}: {
  texto: string;
  activa: boolean;
  indicador?: boolean;
  onPress: () => void;
  testID: string;
}) => (
  <Pressable
    accessibilityRole="tab"
    accessibilityState={{ selected: activa }}
    aria-selected={activa}
    accessibilityLabel={indicador ? `${texto}, nuevo` : texto}
    testID={testID}
    onPress={onPress}
    style={[estilos.pestana, activa && estilos.pestanaActiva]}
  >
    <Text style={activa ? textos.cuerpoSemibold : textos.cuerpo}>{texto}</Text>
    {indicador ? <View testID="indicador-feedback-nuevo" style={estilos.indicador} /> : null}
  </Pressable>
);

const estilos = StyleSheet.create({
  pantalla: { gap: 16 },
  volver: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: 12 },
  titulo: { ...textos.titulo, fontSize: 40, lineHeight: 48 },
  tituloCompacto: { fontSize: 30, lineHeight: 38 },
  columnas: { gap: 16 },
  columnasEnFila: { flexDirection: 'row', alignItems: 'flex-start' },
  columnaMaterial: { flex: 4 },
  columnaTarea: { flex: 5 },
  tarjetaAmarilla: { backgroundColor: colores.amarillo, borderRadius: 24, padding: 12, gap: 12 },
  cabeceraAmarilla: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 4, paddingTop: 4 },
  etiqueta: { borderRadius: 100, paddingHorizontal: 12, paddingVertical: 6 },
  interior: { backgroundColor: colores.blanco, borderRadius: 20, padding: 20, gap: 14 },
  tarjetaBlanca: { backgroundColor: colores.blanco, borderRadius: 24, padding: 20, gap: 16 },
  pestanas: { flexDirection: 'row', backgroundColor: colores.fondo, borderRadius: 8, padding: 0, overflow: 'hidden' },
  pestana: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  pestanaActiva: { backgroundColor: colores.azul },
  indicador: { width: 10, height: 10, borderRadius: 5, backgroundColor: colores.naranja },
  contenidoPestana: { gap: 14 },
});
