import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import {
  alternarSelectorSimulado,
  esAtajoSelectorSimulado,
  ponerSelectorSimulado,
  useSelectorSimulado,
} from '../src/hooks/useSelectorSimulado';
import { useEsMovil } from '../src/hooks/useEsMovil';

// Los selectores de «Simulación de Login» están ocultos para la demo y se muestran con Cmd+Ctrl+T
const tecla = (cambios: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; code: string; key: string }>) => ({
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  code: 'KeyT',
  key: 't',
  ...cambios,
});

const Prueba = ({ nombre }: { nombre: string }) => (useSelectorSimulado() ? <Text>{`${nombre}: visible`}</Text> : null);

beforeEach(() => {
  ponerSelectorSimulado(false);
  (useEsMovil as jest.Mock).mockReturnValue(false);
});

describe('Selector de «Simulación de Login» oculto', () => {
  it('el atajo es Cmd+Ctrl+T en Mac (o Ctrl+Alt+T); otras combinaciones no cuentan', () => {
    expect(esAtajoSelectorSimulado(tecla({ metaKey: true, ctrlKey: true }))).toBe(true);
    expect(esAtajoSelectorSimulado(tecla({ ctrlKey: true, altKey: true }))).toBe(true);
    expect(esAtajoSelectorSimulado(tecla({ metaKey: true, ctrlKey: true, code: 'KeyY', key: 'y' }))).toBe(false);
    expect(esAtajoSelectorSimulado(tecla({ metaKey: true }))).toBe(false); // Cmd+T (nueva pestaña) no
    expect(esAtajoSelectorSimulado(tecla({ ctrlKey: true }))).toBe(false);
  });

  it('empieza oculto y el estado es el mismo en todas las pantallas', async () => {
    await render(
      <>
        <Prueba nombre="Familia" />
        <Prueba nombre="Terapeuta" />
      </>,
    );
    expect(screen.queryByText(/visible/)).toBeNull();

    await act(async () => alternarSelectorSimulado());
    expect(screen.getByText('Familia: visible')).toBeOnTheScreen();
    expect(screen.getByText('Terapeuta: visible')).toBeOnTheScreen();

    await act(async () => alternarSelectorSimulado());
    expect(screen.queryByText(/visible/)).toBeNull();
  });

  it('en la versión móvil no se muestra nunca, aunque se active el atajo', async () => {
    (useEsMovil as jest.Mock).mockReturnValue(true);
    await render(<Prueba nombre="Familia" />);
    await act(async () => alternarSelectorSimulado());
    expect(screen.queryByText(/visible/)).toBeNull();
  });
});
