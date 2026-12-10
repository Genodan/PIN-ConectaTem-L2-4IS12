import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Href, useRouter } from 'expo-router';
import { colores, fuentes, textos } from '../../tema/kairos';
import { ZONA_TACTIL_MINIMA } from '../../hooks/useEsMovil';
import { useNotificaciones } from '../../hooks/useNotificaciones';
import { Notificacion, TipoNotificacion } from '../../services/notificacionesService';
import { VentanaKairos } from './Comunes';

// UT 1139 · Campana de la cabecera: el número es lo que hay sin revisar; al pulsarla se abre la lista y cada
// notificación lleva a la pantalla donde se revisa. No hay historial: una notificación desaparece al revisarla.
const ETIQUETA: Record<TipoNotificacion, string> = {
  mensaje: 'Mensaje',
  tarea: 'Tarea',
  feedback: 'Feedback',
  entrega: 'Entrega',
  recordatorio: 'Último día',
};

const fechaCorta = (iso: string | null) => {
  if (!iso) return null;
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
};

export const CampanaNotificaciones = ({
  rol,
  id,
}: {
  rol: 'familia' | 'terapeuta';
  id?: string | null;
}) => {
  const router = useRouter();
  const { notificaciones, total } = useNotificaciones(rol, id);
  const [abierta, setAbierta] = useState(false);

  const abrir = (notificacion: Notificacion) => {
    setAbierta(false);
    router.replace(notificacion.destino as Href);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={total > 0 ? `Notificaciones, ${total} ${total === 1 ? 'nueva' : 'nuevas'}` : 'Notificaciones'}
        testID="campana-notificaciones"
        onPress={() => setAbierta(true)}
        style={estilos.campana}
      >
        <Image source={require('../../../assets/kairos/campana.svg')} style={estilos.icono} contentFit="contain" />
        {total > 0 ? (
          <View testID="campana-contador" style={estilos.contador}>
            <Text style={estilos.textoContador}>{total > 9 ? '9+' : total}</Text>
          </View>
        ) : null}
      </Pressable>

      <VentanaKairos
        visible={abierta}
        titulo="Notificaciones"
        subtitulo={total > 0 ? `${total} ${total === 1 ? 'novedad' : 'novedades'} por revisar` : undefined}
        onCerrar={() => setAbierta(false)}
        testID="ventana-notificaciones"
      >
        {notificaciones.length === 0 ? (
          <Text testID="sin-notificaciones" style={textos.cuerpo}>
            No tienes notificaciones nuevas.
          </Text>
        ) : (
          notificaciones.map((n) => (
            <Pressable
              key={n.id}
              accessibilityRole="link"
              testID="notificacion"
              onPress={() => abrir(n)}
              style={[estilos.fila, n.tipo === 'recordatorio' && estilos.filaRecordatorio]}
            >
              <View style={[estilos.punto, n.tipo === 'recordatorio' && estilos.puntoRecordatorio]} />
              <View style={estilos.textos}>
                <Text style={textos.microSemibold}>
                  {ETIQUETA[n.tipo]}
                  {fechaCorta(n.fecha) ? ` · ${fechaCorta(n.fecha)}` : ''}
                </Text>
                <Text style={textos.cuerpoSemibold}>{n.titulo}</Text>
                {n.detalle ? (
                  <Text style={textos.cuerpo} numberOfLines={2}>
                    {n.detalle}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))
        )}
      </VentanaKairos>
    </>
  );
};

const estilos = StyleSheet.create({
  // Zona táctil de 44 px (UT 1797)
  campana: {
    width: ZONA_TACTIL_MINIMA,
    height: ZONA_TACTIL_MINIMA,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.blanco,
  },
  icono: { width: 18.6, height: 20 },
  contador: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.naranja,
  },
  textoContador: { fontFamily: fuentes.bold, fontSize: 11, lineHeight: 14, color: colores.blanco },
  fila: {
    minHeight: ZONA_TACTIL_MINIMA,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colores.naranja,
    backgroundColor: colores.blanco,
  },
  filaRecordatorio: {
    borderColor: colores.rojo,
    backgroundColor: '#FFF5F4',
  },
  punto: { width: 10, height: 10, marginTop: 4, borderRadius: 5, backgroundColor: colores.naranja },
  puntoRecordatorio: { backgroundColor: colores.rojo },
  textos: { flex: 1, gap: 2 },
});
