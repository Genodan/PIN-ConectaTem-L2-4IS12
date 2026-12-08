import { useWindowDimensions } from 'react-native';

// Por debajo de este ancho (px) la interfaz se muestra en versión móvil: una sola columna, márgenes de 16 px
// y zonas táctiles de al menos 44 px (UT 1797). Es el mismo límite que ya usaba la familia.
export const ANCHO_MAXIMO_MOVIL = 768;

// Zona táctil mínima recomendada para el dedo (px)
export const ZONA_TACTIL_MINIMA = 44;

export const useEsMovil = (): boolean => {
  const { width } = useWindowDimensions();
  return width < ANCHO_MAXIMO_MOVIL;
};
