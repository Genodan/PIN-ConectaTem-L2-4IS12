import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { horaRelativa } from '../services/inicioTerapeutaService';
import { colores, textos } from '../tema/kairos';
import {
  AutorMensaje,
  Mensaje,
  enviarMensaje,
  marcarComoLeidos,
  obtenerMensajes,
  suscribirseAMensajes,
  unirMensajes,
} from '../services/mensajesService';

const textoDeError = (error: unknown) => (error instanceof Error ? error.message : 'Error desconocido');

// «Hoy, 10:05», «Ayer, 18:30» o «26 nov, 10:05» (como los comentarios de Figma)
const formatearHora = (iso: string) => horaRelativa(iso);

interface PropsChat {
  pacienteId: string;
  terapeutaId: string;
  autor: AutorMensaje; // quién usa el chat: sus mensajes salen a la derecha
  nombreOtro: string; // etiqueta de sus mensajes: la terapeuta (para la familia) o la familia (para la terapeuta)
  destinatario?: string; // cómo se nombra en una frase («Escribe a la familia de Lucas»); por defecto, nombreOtro
  soloLectura?: boolean; // conversación con una terapeuta anterior
}

// UT 1095 · Conversación entre la familia y su terapeuta, con los mensajes nuevos en tiempo real.
// Estilo KAIRÓS: los mensajes propios a la derecha (azul), los recibidos a la izquierda (gris claro) y, abajo,
// el campo y el botón verde redondo de enviar (Figma: «Comentarios» de la práctica).
export const Chat = ({ pacienteId, terapeutaId, autor, nombreOtro, destinatario, soloLectura = false }: PropsChat) => {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError(null);
    setMensajes([]);
    // UT 1139: quien tiene la conversación abierta lee los mensajes de la otra parte: se marcan como leídos
    // (así se apagan los indicadores de «mensajes nuevos»). Si falla, no se estorba a la conversación.
    const marcarLeidos = () =>
      marcarComoLeidos(pacienteId, terapeutaId, autor).catch((e) => console.error('No se pudo marcar como leído:', e));

    obtenerMensajes(pacienteId, terapeutaId)
      .then((lista) => {
        if (!activo) return;
        setMensajes((actuales) => unirMensajes(actuales, lista));
        marcarLeidos();
      })
      .catch((e) => activo && setError(textoDeError(e)))
      .finally(() => activo && setCargando(false));

    const dejarDeEscuchar = suscribirseAMensajes(pacienteId, terapeutaId, (nuevo) => {
      if (!activo) return;
      setMensajes((actuales) => unirMensajes(actuales, [nuevo]));
      if (nuevo.enviado_por !== autor) marcarLeidos();
    });
    return () => {
      activo = false;
      dejarDeEscuchar();
    };
  }, [pacienteId, terapeutaId, autor]);

  const enviar = async () => {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const enviado = await enviarMensaje({ pacienteId, terapeutaId, autor, texto });
      setMensajes((actuales) => unirMensajes(actuales, [enviado]));
      setTexto('');
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setEnviando(false);
    }
  };

  const sePuedeEnviar = !enviando && !!texto.trim();

  return (
    <View style={styles.container}>
      {cargando ? (
        <ActivityIndicator size="small" color={colores.amarillo} />
      ) : mensajes.length === 0 ? (
        <Text style={[textos.cuerpo, styles.vacio]}>
          {soloLectura ? 'No hay mensajes en esta conversación.' : `Todavía no hay mensajes. Escribe a ${destinatario ?? nombreOtro}.`}
        </Text>
      ) : (
        <View testID="lista-mensajes" style={styles.lista}>
          {mensajes.map((m) => {
            const propio = m.enviado_por === autor;
            return (
              <View
                key={m.id}
                testID={propio ? 'mensaje-propio' : 'mensaje-recibido'}
                style={[styles.burbuja, propio ? styles.propio : styles.recibido]}
              >
                <View style={styles.cabeceraMensaje}>
                  <Text style={textos.cuerpoSemibold}>{propio ? 'Tú' : nombreOtro}</Text>
                  <Text style={[textos.micro, styles.hora]}>{`· ${formatearHora(m.fecha_envio)}`}</Text>
                </View>
                <Text style={textos.cuerpo}>{m.texto}</Text>
              </View>
            );
          })}
        </View>
      )}

      {error ? <Text style={[textos.cuerpo, styles.error]}>{error}</Text> : null}

      {soloLectura ? (
        <Text style={[textos.cuerpo, styles.aviso]}>Conversación con una terapeuta anterior: solo lectura.</Text>
      ) : (
        <View style={styles.escribir}>
          <TextInput
            style={[textos.cuerpo, styles.campo]}
            accessibilityLabel="Escribe un mensaje"
            placeholder="Escribe un mensaje…"
            placeholderTextColor={colores.grisOscuro}
            value={texto}
            onChangeText={setTexto}
            multiline
            maxLength={1000}
            editable={!enviando}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar el mensaje"
            accessibilityState={{ disabled: !sePuedeEnviar, busy: enviando }}
            testID="boton-enviar-mensaje"
            disabled={!sePuedeEnviar}
            onPress={enviar}
            style={({ pressed }) => [styles.botonEnviar, !sePuedeEnviar && styles.desactivado, pressed && styles.pulsado]}
          >
            {enviando ? (
              <ActivityIndicator size="small" color={colores.blanco} />
            ) : (
              <Image source={require('../../assets/kairos/enviar.svg')} style={styles.iconoEnviar} contentFit="contain" />
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 16 },
  vacio: { color: colores.grisOscuro },
  lista: { gap: 12 },
  burbuja: { maxWidth: '80%', gap: 6, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16 },
  propio: { alignSelf: 'flex-end', backgroundColor: colores.azul, borderBottomRightRadius: 4 },
  recibido: { alignSelf: 'flex-start', backgroundColor: colores.fondo, borderBottomLeftRadius: 4 },
  cabeceraMensaje: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  hora: { color: colores.textoSecundario },
  error: { color: '#B71C1C' },
  aviso: { color: colores.grisOscuro },
  // Campo y botón de enviar (Figma: entrada de 52 px y círculo verde con la flecha)
  escribir: { flexDirection: 'row', alignItems: 'flex-end', gap: 16 },
  campo: {
    flex: 1,
    minHeight: 52,
    maxHeight: 160,
    paddingHorizontal: 14,
    paddingVertical: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
    textAlignVertical: 'top',
  },
  botonEnviar: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.verde,
  },
  desactivado: { opacity: 0.4 },
  pulsado: { opacity: 0.8 },
  iconoEnviar: { width: 22, height: 20 },
});
