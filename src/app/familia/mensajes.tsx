import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Chat } from '../../components/Chat';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import { useSesionFamiliaOpcional } from '../../sesion/SesionFamilia';
import { ConversacionesDeLaFamilia, obtenerConversacionesDeLaFamilia } from '../../services/mensajesService';
import { textos } from '../../tema/kairos';
import { useEsMovil } from '../../hooks/useEsMovil';

// UT 1095 · Mensajes de la familia con su terapeuta (pestaña «Mi terapeuta» en la interfaz KAIRÓS).
export default function MensajesFamiliaScreen() {
  const { pacienteId: paramId } = useLocalSearchParams<{ pacienteId?: string }>();
  const sesion = useSesionFamiliaOpcional();
  const esMovil = useEsMovil();
  const pacienteId = paramId || sesion?.pacienteActual || undefined;

  const [conversaciones, setConversaciones] = useState<ConversacionesDeLaFamilia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [anteriorAbierta, setAnteriorAbierta] = useState<string | null>(null);

  useEffect(() => {
    if (!pacienteId) return;
    let activo = true;
    setConversaciones(null);
    setError(null);
    obtenerConversacionesDeLaFamilia(pacienteId)
      .then((datos) => activo && setConversaciones(datos))
      .catch((e) => activo && setError(e instanceof Error ? e.message : 'Error desconocido'));
    return () => {
      activo = false;
    };
  }, [pacienteId]);

  return (
    <PantallaFamilia pestana="terapeuta" pacienteId={pacienteId ?? null}>
      <View style={styles.contenido}>
        <Text style={esMovil ? textos.tituloMovil : textos.titulo}>Mi terapeuta</Text>

        {!pacienteId ? (
          <Text style={styles.vacio}>Elige primero una familia en el panel.</Text>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : !conversaciones ? (
          <ActivityIndicator size="large" color="#0050b3" style={{ marginTop: 30 }} />
        ) : (
          <>
            {conversaciones.actual ? (
              <View style={styles.tarjeta}>
                <Text style={styles.titulo}>{`Mensajes con ${conversaciones.actual.nombre}`}</Text>
                <Text style={styles.subtitulo}>Para dudas cortas sobre las prácticas.</Text>
                <Chat
                  pacienteId={pacienteId}
                  terapeutaId={conversaciones.actual.terapeutaId}
                  autor="paciente"
                  nombreOtro={conversaciones.actual.nombre}
                />
              </View>
            ) : (
              <Text style={styles.vacio}>Todavía no tenéis terapeuta asignada.</Text>
            )}

            {conversaciones.anteriores.length > 0 && (
              <View style={styles.anteriores}>
                <Text style={styles.tituloAnteriores}>Conversaciones anteriores</Text>
                {conversaciones.anteriores.map((t) => (
                  <View key={t.terapeutaId} style={styles.tarjeta}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setAnteriorAbierta(anteriorAbierta === t.terapeutaId ? null : t.terapeutaId)}
                    >
                      <Text style={styles.nombreAnterior}>{t.nombre}</Text>
                    </Pressable>
                    {anteriorAbierta === t.terapeutaId && (
                      <Chat
                        pacienteId={pacienteId}
                        terapeutaId={t.terapeutaId}
                        autor="paciente"
                        nombreOtro={t.nombre}
                        soloLectura
                      />
                    )}
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  contenido: { gap: 16 },
  tarjeta: { backgroundColor: '#fff', borderRadius: 16, padding: 18, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 },
  titulo: { fontSize: 18, fontWeight: 'bold', color: '#1F5C8C' },
  subtitulo: { fontSize: 13, color: '#666' },
  anteriores: { gap: 10 },
  tituloAnteriores: { fontSize: 15, fontWeight: 'bold', color: '#555' },
  nombreAnterior: { fontSize: 15, fontWeight: 'bold', color: '#333' },
  vacio: { fontStyle: 'italic', color: '#666', textAlign: 'center', marginTop: 30 },
  error: { color: '#a8071a', fontWeight: 'bold', textAlign: 'center', marginTop: 30 },
});
