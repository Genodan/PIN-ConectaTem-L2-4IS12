import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { colores, textos } from '../../tema/kairos';
import { EstadoEvidencia, Evidencia } from '../../services/evidenciasService';
import { horaRelativa, patronDeModulo } from '../../services/inicioTerapeutaService';
import { PATRONES } from './BloquesInicioTerapeuta';

// Columna izquierda de «Evidencias» (Figma: «CORREGIR PRÁCTICAS - TERAPEUTA», «Bandeja y revisión»)

export const TEXTO_ESTADO: Record<EstadoEvidencia, string> = { 'por-revisar': 'Por revisar', revisada: 'Revisada' };

// Pastilla de estado: amarilla mientras está por revisar, verde cuando ya tiene feedback
export const EstadoPastilla = ({ estado, grande }: { estado: EstadoEvidencia; grande?: boolean }) => (
  <View style={[estilos.pastilla, grande && estilos.pastillaGrande, estado === 'revisada' && estilos.pastillaRevisada]}>
    <Text style={[grande ? textos.cuerpo : estilos.textoPastilla, estado === 'revisada' && estilos.textoBlanco]}>
      {TEXTO_ESTADO[estado]}
    </Text>
  </View>
);

// Pestañas «Por revisar · N» / «Revisadas · N»
export const PestanasEvidencias = ({
  activa,
  porRevisar,
  revisadas,
  onCambiar,
}: {
  activa: EstadoEvidencia;
  porRevisar: number;
  revisadas: number;
  onCambiar: (p: EstadoEvidencia) => void;
}) => (
  <View style={estilos.pestanas} accessibilityRole="tablist">
    {(
      [
        ['por-revisar', `Por revisar · ${porRevisar}`],
        ['revisada', `Revisadas · ${revisadas}`],
      ] as const
    ).map(([clave, texto]) => {
      const esActiva = clave === activa;
      return (
        <Pressable
          key={clave}
          accessibilityRole="tab"
          accessibilityState={{ selected: esActiva }}
          testID={`pestana-${clave}`}
          style={[estilos.pestana, esActiva && estilos.pestanaActiva]}
          onPress={() => onCambiar(clave)}
        >
          <Text style={esActiva ? textos.cuerpoSemibold : textos.cuerpo}>{texto}</Text>
        </Pressable>
      );
    })}
  </View>
);

// Las primeras palabras de las instrucciones, entre comillas: «Imitar movimientos de brazos…»
const extracto = (texto: string | null, maximo = 38) => {
  if (!texto) return '';
  const linea = texto.replace(/\s+/g, ' ').trim();
  return `«${linea.length > maximo ? linea.slice(0, maximo).trimEnd() + '…' : linea}»`;
};

// Tarjeta de una práctica enviada. La elegida lleva una franja amarilla a la izquierda.
export const TarjetaEvidenciaBandeja = ({
  evidencia,
  seleccionada,
  onPress,
  hoy,
}: {
  evidencia: Evidencia;
  seleccionada: boolean;
  onPress: () => void;
  hoy?: Date;
}) => {
  const patron = patronDeModulo(evidencia.modulo);
  const pie = [horaRelativa(evidencia.fechaEnvio, hoy), extracto(evidencia.instrucciones)].filter(Boolean).join(' · ');
  return (
    <View style={[estilos.marco, seleccionada && estilos.marcoSeleccionado]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: seleccionada }}
        accessibilityLabel={`${evidencia.titulo}, ${evidencia.nino}${evidencia.nueva ? ', nueva' : ''}`}
        testID="tarjeta-evidencia-bandeja"
        style={estilos.tarjeta}
        onPress={onPress}
      >
        <View style={estilos.fila}>
          <View style={[estilos.indicador, !patron && estilos.indicadorSinPatron]}>
            {patron && <Image source={PATRONES[patron]} style={estilos.patron} contentFit="cover" />}
          </View>
          <View style={estilos.textos}>
            <View style={estilos.cabecera}>
              <Text style={[textos.cuerpo, estilos.flex]} numberOfLines={1}>
                {evidencia.modulo} · {evidencia.nino}
              </Text>
              {/* UT 1139: entrega que la terapeuta aún no ha abierto */}
              {evidencia.nueva ? <View testID="entrega-nueva" style={estilos.puntoNuevo} /> : null}
              <EstadoPastilla estado={evidencia.estado} />
            </View>
            <Text style={textos.cuerpoGrande} numberOfLines={2}>
              Tarea #{evidencia.numero} · {evidencia.titulo}
            </Text>
          </View>
        </View>
        {pie ? (
          <Text style={textos.cuerpo} numberOfLines={1}>
            {pie}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
};

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  pestanas: { flexDirection: 'row', height: 48, borderRadius: 8, overflow: 'hidden', backgroundColor: colores.blanco },
  pestana: { flex: 1, minHeight: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  pestanaActiva: { backgroundColor: colores.azul },
  marco: { borderRadius: 16 },
  marcoSeleccionado: { backgroundColor: colores.amarillo, paddingLeft: 16 },
  tarjeta: { gap: 16, padding: 24, borderRadius: 16, backgroundColor: colores.blanco },
  fila: { flexDirection: 'row', gap: 16 },
  indicador: { width: 56, height: 56, borderRadius: 10, overflow: 'hidden' },
  indicadorSinPatron: { backgroundColor: colores.amarillo },
  patron: { width: 56, height: 56 },
  textos: { flex: 1, gap: 8, justifyContent: 'space-between' },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  puntoNuevo: { width: 10, height: 10, borderRadius: 5, backgroundColor: colores.naranja },
  pastilla: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colores.amarillo },
  pastillaGrande: { paddingHorizontal: 24, paddingVertical: 12 },
  pastillaRevisada: { backgroundColor: colores.verde },
  textoPastilla: { ...textos.micro, fontSize: 13 },
  textoBlanco: { color: colores.blanco },
});
