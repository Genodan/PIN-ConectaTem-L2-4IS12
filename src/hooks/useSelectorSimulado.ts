import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useEsMovil } from './useEsMovil';

// Selectores de «Simulación de Login» (cambiar de familia o de terapeuta) ocultos para la demo.
// Se muestran y se ocultan con un atajo de teclado en la web: Cmd+Ctrl+T en Mac (o Ctrl+Alt+T en Windows/Linux).
// El estado es uno para toda la app, así que se mantiene al cambiar de pantalla.
// En la versión móvil no se muestra nunca (allí no hay teclado y la demo se ve limpia).
// Desaparecerá con el inicio de sesión de verdad (UT 1092).

let visible = false;
const oyentes = new Set<() => void>();

export const ponerSelectorSimulado = (valor: boolean) => {
  visible = valor;
  oyentes.forEach((avisar) => avisar());
};

export const alternarSelectorSimulado = () => ponerSelectorSimulado(!visible);

type Tecla = { metaKey: boolean; ctrlKey: boolean; altKey: boolean; code?: string; key?: string };

export const esAtajoSelectorSimulado = (e: Tecla) =>
  ((e.metaKey && e.ctrlKey) || (e.ctrlKey && e.altKey && !e.metaKey)) &&
  (e.code === 'KeyT' || e.key?.toLowerCase() === 't');

const alPulsar = (e: KeyboardEvent) => {
  if (!esAtajoSelectorSimulado(e)) return;
  e.preventDefault();
  alternarSelectorSimulado();
};

// Un único oyente de teclado aunque haya varias pantallas montadas a la vez (si no, el atajo se anularía)
let pantallasEscuchando = 0;

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
};

export const useSelectorSimulado = (): boolean => {
  const esMovil = useEsMovil();
  const mostrar = useSyncExternalStore(suscribir, () => visible, () => visible);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (pantallasEscuchando++ === 0) window.addEventListener('keydown', alPulsar);
    return () => {
      if (--pantallasEscuchando === 0) window.removeEventListener('keydown', alPulsar);
    };
  }, []);

  return mostrar && !esMovil;
};
