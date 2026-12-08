import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Linking, TouchableOpacity, Alert } from 'react-native';
import { obtenerTareasCompletadas, obtenerUrlVideo } from '../services/tareasService';
import { marcarEntregaVistaPorLaTerapeuta, suscribirseANovedades } from '../services/novedadesService';
import { colores } from '../tema/kairos';
import { DarFeedback } from './DarFeedback';

export const RevisionTareas = ({ terapeutaIdActual }: { terapeutaIdActual: string }) => {
  const [tareas, setTareas] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  // silenciosa: se recarga la bandeja sin cambiarla por el indicador de carga, para no perder lo que se esté escribiendo
  const cargarTareas = async ({ silenciosa = false }: { silenciosa?: boolean } = {}) => {
    if (!terapeutaIdActual) return;
    if (!silenciosa) setCargando(true);
    try {
      const datos = await obtenerTareasCompletadas(terapeutaIdActual);
      setTareas(datos || []);
    } catch (error: any) {
      if (!silenciosa) Alert.alert('Error', error.message);
    } finally {
      if (!silenciosa) setCargando(false);
    }
  };

  // Recargar la lista si el terapeuta cambia en el simulador
  useEffect(() => {
    setAviso(null);
    cargarTareas();
  }, [terapeutaIdActual]);

  // UT 1139: si una familia envía una práctica con la bandeja abierta, aparece sin recargar la pantalla
  useEffect(() => {
    if (!terapeutaIdActual) return;
    return suscribirseANovedades('terapeuta_id', terapeutaIdActual, () => cargarTareas({ silenciosa: true }));
  }, [terapeutaIdActual]);

  // UT 1099: tras enviar el feedback, la práctica sale de la bandeja
  const alEnviarFeedback = () => {
    setAviso('Feedback enviado. La práctica pasa a «Con feedback».');
    cargarTareas();
  };

  // El vídeo está en un bucket privado: se pide una URL temporal justo al abrirlo
  // UT 1139: abrir el vídeo de una entrega es abrir la entrega: deja de contar como nueva
  const abrirVideo = async (tareaId: string, videoUrl: string) => {
    try {
      await Linking.openURL(await obtenerUrlVideo(videoUrl));
    } catch (error: any) {
      Alert.alert('Error', error.message);
      return;
    }
    try {
      const vistoEn = await marcarEntregaVistaPorLaTerapeuta(tareaId);
      setTareas((actuales) => actuales.map((t) => (t.id === tareaId ? { ...t, visto_por_terapeuta_en: vistoEn } : t)));
    } catch (error) {
      // Si no se puede guardar el «visto», la entrega sigue señalada como nueva, pero el vídeo ya se ha abierto
      console.error('No se pudo marcar la entrega como vista:', error);
    }
  };

  if (cargando) return <ActivityIndicator size="small" color="#0000ff" />;

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>Bandeja de Entrada (Vídeos Recibidos)</Text>
      {aviso && <Text style={styles.aviso}>{aviso}</Text>}
      
      {tareas.length === 0 ? (
        <Text style={styles.textoVacio}>No tienes tareas pendientes de revisar.</Text>
      ) : (
        tareas.map((tarea) => {
          const paciente = tarea.pacientes;
          const modulo = tarea.modulos;
          // Formateamos la fecha si existe
          const fechaEnvio = tarea.fecha_envio 
            ? new Date(tarea.fecha_envio).toLocaleDateString() 
            : 'Reciente';

          const esNueva = !tarea.visto_por_terapeuta_en;

          return (
            <View key={tarea.id} testID="entrega-practica" style={[styles.tarjeta, esNueva && styles.tarjetaNueva]}>
              <View style={styles.cabeceraTarjeta}>
                <Text style={styles.paciente}>
                  Niño: {paciente?.nombre_nino} ({paciente?.nombre_familia})
                </Text>
                <View style={styles.badges}>
                  {esNueva && (
                    <Text testID="entrega-nueva" style={styles.badgeNueva}>
                      Nueva
                    </Text>
                  )}
                  <Text style={styles.estadoBadge}>Por revisar</Text>
                </View>
              </View>
              
              <Text style={styles.modulo}>Módulo: {modulo?.titulo}</Text>
              <Text style={styles.fecha}>Enviado el: {fechaEnvio}</Text>

              {tarea.video_url && (
                <TouchableOpacity 
                  style={styles.botonVideo} 
                  onPress={() => abrirVideo(tarea.id, tarea.video_url)}
                >
                  <Text style={styles.textoBotonVideo}>▶️ Ver vídeo de la práctica</Text>
                </TouchableOpacity>
              )}

              <DarFeedback practicaId={tarea.id} onEnviado={alEnviarFeedback} />
            </View>
          );
        })
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginTop: 20, padding: 15, backgroundColor: '#f0f8ff', borderRadius: 10, borderWidth: 1, borderColor: '#bae7ff' },
  titulo: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, color: '#0050b3' },
  aviso: { color: '#237804', fontWeight: 'bold', marginBottom: 12 },
  textoVacio: { fontStyle: 'italic', color: '#666' },
  tarjeta: { backgroundColor: '#fff', padding: 15, borderRadius: 8, marginBottom: 10, elevation: 2, borderWidth: 1, borderColor: '#e6e6e6' },
  cabeceraTarjeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  // UT 1139: entrega nueva, sin abrir, con el naranja de la marca
  tarjetaNueva: { borderColor: colores.naranja, borderWidth: 2 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeNueva: { color: '#fff', fontWeight: 'bold', fontSize: 12, backgroundColor: colores.naranja, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  paciente: { fontWeight: 'bold', fontSize: 16, color: '#333' },
  estadoBadge: { color: '#004085', fontWeight: 'bold', fontSize: 12, backgroundColor: '#cce5ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  modulo: { color: '#555', marginBottom: 4 },
  fecha: { color: '#888', fontSize: 12, marginBottom: 12 },
  botonVideo: { backgroundColor: '#e6f7ff', minHeight: 44, justifyContent: 'center', padding: 10, borderRadius: 5, alignItems: 'center', borderWidth: 1, borderColor: '#91d5ff' },
  textoBotonVideo: { color: '#0050b3', fontWeight: 'bold' }
});