import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { BotonTactil } from '../src/components/BotonTactil';
import { BotonCuadrado } from '../src/components/kairos/Comunes';
import { ZONA_TACTIL_MINIMA, useEsMovil } from '../src/hooks/useEsMovil';

// UT 1797 · Mejora para móviles: zonas táctiles de al menos 44 px.
describe('BotonTactil', () => {
  it('se comporta como un botón: muestra el título y llama a onPress', async () => {
    const alPulsar = jest.fn();
    await render(<BotonTactil title="Guardar" onPress={alPulsar} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));

    expect(alPulsar).toHaveBeenCalledTimes(1);
  });

  it('desactivado, no llama a onPress', async () => {
    const alPulsar = jest.fn();
    await render(<BotonTactil title="Guardar" disabled onPress={alPulsar} />);

    await fireEvent.press(screen.getByText('Guardar'));

    expect(alPulsar).not.toHaveBeenCalled();
  });

  it('mide al menos 44 px de alto y de ancho', async () => {
    await render(<BotonTactil title="Ok" testID="boton" onPress={jest.fn()} />);

    const estilo = StyleSheet.flatten(screen.getByTestId('boton').props.style);

    expect(estilo.minHeight).toBeGreaterThanOrEqual(ZONA_TACTIL_MINIMA);
    expect(estilo.minWidth).toBeGreaterThanOrEqual(ZONA_TACTIL_MINIMA);
  });
});

describe('BotonCuadrado', () => {
  const medidas = async () => {
    await render(<BotonCuadrado etiqueta="Cerrar" texto="×" onPress={jest.fn()} />);
    return StyleSheet.flatten(screen.getByLabelText('Cerrar').props.style);
  };

  afterEach(() => (useEsMovil as jest.Mock).mockReturnValue(false));

  it('en móvil mide 44×44 px', async () => {
    (useEsMovil as jest.Mock).mockReturnValue(true);

    const estilo = await medidas();

    expect(estilo.width).toBe(ZONA_TACTIL_MINIMA);
    expect(estilo.height).toBe(ZONA_TACTIL_MINIMA);
  });

  it('en escritorio mantiene los 32 px de siempre', async () => {
    const estilo = await medidas();

    expect(estilo.width).toBe(32);
    expect(estilo.height).toBe(32);
  });
});
