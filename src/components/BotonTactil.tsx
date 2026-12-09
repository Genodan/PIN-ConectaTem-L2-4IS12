import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { ZONA_TACTIL_MINIMA } from '../hooks/useEsMovil';

// Sustituye al «Button» de React Native (UT 1797): mismas propiedades (title, onPress, disabled, color) y el mismo
// aspecto, pero con una altura mínima de 44 px para que se pulse bien con el dedo. «Button» no deja cambiar su tamaño.
export const BotonTactil = ({
  title,
  onPress,
  disabled = false,
  color = '#2196F3',
  testID,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  color?: string;
  testID?: string;
}) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    testID={testID}
    disabled={disabled}
    onPress={onPress}
    style={[styles.boton, { backgroundColor: disabled ? '#dfdfdf' : color }]}
  >
    <Text style={[styles.texto, disabled && styles.textoDesactivado]}>{title}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  boton: {
    minHeight: ZONA_TACTIL_MINIMA,
    minWidth: ZONA_TACTIL_MINIMA,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { color: '#fff', fontWeight: '500', fontSize: 14, textAlign: 'center', textTransform: 'uppercase' },
  textoDesactivado: { color: '#a1a1a1' },
});
