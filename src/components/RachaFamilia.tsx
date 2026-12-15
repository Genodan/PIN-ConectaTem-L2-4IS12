import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InsigniaConseguida, ResumenRacha } from '../services/rachaService';
import { colores, textos } from '../tema/kairos';

const semanas = (n: number) => `${n} ${n === 1 ? 'semana' : 'semanas'}`;

// Mensaje principal, siempre en positivo: nunca se habla de «perder» la racha
export const mensajeRacha = ({ rachaActual, practicasEnviadas }: ResumenRacha) => {
  if (practicasEnviadas === 0) return 'Cuando enviéis vuestra primera práctica, aquí veréis vuestro camino juntos.';
  if (rachaActual === 0) return 'Esta semana es una buena ocasión para practicar juntos.';
  return `Lleváis ${semanas(rachaActual)} seguidas practicando juntos.`;
};

// UT 1449 · Racha semanal y logros de la familia. Solo muestra datos: el cálculo está en rachaService.
export const RachaFamilia = ({ resumen }: { resumen: ResumenRacha }) => (
  <View style={styles.container}>
    <Text style={styles.titulo}>Vuestro camino</Text>
    <Text style={styles.mensaje}>{mensajeRacha(resumen)}</Text>

    {resumen.practicasEnviadas > 0 && (
      <Text style={styles.datos}>
        Vuestra mejor racha: {semanas(resumen.mejorRacha)} · Prácticas enviadas: {resumen.practicasEnviadas}
      </Text>
    )}

    {resumen.insignias.length > 0 && (
      <View style={styles.insignias}>
        {resumen.insignias.map((insignia) => (
          <View key={insignia.clave} style={styles.insignia} accessibilityLabel={`${insignia.titulo}. ${insignia.descripcion}`}>
            <Text style={styles.tituloInsignia}>{insignia.titulo}</Text>
            <Text style={styles.descripcionInsignia}>{insignia.descripcion}</Text>
          </View>
        ))}
      </View>
    )}
  </View>
);

// En el historial, encima de la práctica con la que se consiguió una insignia
export const MarcaInsignias = ({ insignias }: { insignias: InsigniaConseguida[] }) => (
  <View style={styles.marca}>
    {insignias.map((insignia) => (
      <Text key={insignia.clave} style={styles.textoMarca}>
        Aquí conseguisteis la insignia «{insignia.titulo}»
      </Text>
    ))}
  </View>
);

// Estilo KAIRÓS: bloque amarillo como «Tu semana, paso a paso» del inicio de la familia
const styles = StyleSheet.create({
  marca: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 4 },
  textoMarca: { ...textos.microSemibold },
  container: { gap: 8, padding: 24, borderRadius: 24, backgroundColor: colores.amarillo },
  titulo: { ...textos.tituloSeccion },
  mensaje: { ...textos.cuerpoGrande },
  datos: { ...textos.cuerpo },
  insignias: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  insignia: { gap: 2, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16, backgroundColor: colores.blanco, maxWidth: 260 },
  tituloInsignia: { ...textos.cuerpoSemibold },
  descripcionInsignia: { ...textos.micro, color: colores.textoSecundario },
});
