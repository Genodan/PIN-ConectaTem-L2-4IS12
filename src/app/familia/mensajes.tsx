import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Chat } from '../../components/Chat';
import { PantallaFamilia } from '../../components/kairos/PantallaFamilia';
import { useSesionFamiliaOpcional } from '../../sesion/SesionFamilia';
import { ConversacionesDeLaFamilia, obtenerConversacionesDeLaFamilia } from '../../services/mensajesService';
import { colores, textos } from '../../tema/kairos';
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
        <View style={styles.introduccion}>
          <Text accessibilityRole="header" style={esMovil ? textos.tituloMovil : textos.titulo}>
            Mi terapeuta
          </Text>
          <Text style={textos.cuerpo}>Para dudas cortas sobre las prácticas.</Text>
        </View>

        {!pacienteId ? (
          <Text style={[textos.cuerpo, styles.secundario]}>Elige primero una familia en el panel.</Text>
        ) : error ? (
          <Text style={[textos.cuerpo, styles.error]}>{error}</Text>
        ) : !conversaciones ? (
          <ActivityIndicator size="large" color={colores.amarillo} style={styles.cargando} />
        ) : (
          <>
            {conversaciones.actual ? (
              <View style={[styles.tarjeta, esMovil && styles.tarjetaMovil]}>
                <Text style={textos.tituloSeccion}>{`Mensajes con ${conversaciones.actual.nombre}`}</Text>
                <Chat
                  pacienteId={pacienteId}
                  terapeutaId={conversaciones.actual.terapeutaId}
                  autor="paciente"
                  nombreOtro={conversaciones.actual.nombre}
                />
              </View>
            ) : (
              <Text style={[textos.cuerpo, styles.secundario]}>Todavía no tenéis terapeuta asignada.</Text>
            )}

            {conversaciones.anteriores.length > 0 && (
              <View style={styles.anteriores}>
                <Text style={textos.tituloSeccion}>Conversaciones anteriores</Text>
                {conversaciones.anteriores.map((t) => {
                  const abierta = anteriorAbierta === t.terapeutaId;
                  return (
                    <View key={t.terapeutaId} style={[styles.tarjeta, esMovil && styles.tarjetaMovil]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: abierta }}
                        accessibilityLabel={`${abierta ? 'Ocultar' : 'Ver'} la conversación con ${t.nombre}`}
                        style={styles.filaAnterior}
                        onPress={() => setAnteriorAbierta(abierta ? null : t.terapeutaId)}
                      >
                        <Text style={[textos.cuerpoGrande, styles.flex]}>{t.nombre}</Text>
                        <Image
                          source={require('../../../assets/kairos/desplegar.svg')}
                          style={[styles.iconoDesplegar, abierta && styles.girado]}
                          contentFit="contain"
                        />
                      </Pressable>
                      {abierta && (
                        <Chat
                          pacienteId={pacienteId}
                          terapeutaId={t.terapeutaId}
                          autor="paciente"
                          nombreOtro={t.nombre}
                          soloLectura
                        />
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </View>
    </PantallaFamilia>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  contenido: { gap: 24 },
  introduccion: { gap: 12 },
  tarjeta: { gap: 24, padding: 24, borderRadius: 24, backgroundColor: colores.blanco },
  tarjetaMovil: { padding: 16 },
  anteriores: { gap: 16 },
  filaAnterior: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44 },
  iconoDesplegar: { width: 42, height: 42 },
  girado: { transform: [{ rotate: '180deg' }] },
  secundario: { color: colores.grisOscuro },
  error: { color: '#B71C1C' },
  cargando: { marginTop: 30 },
});
