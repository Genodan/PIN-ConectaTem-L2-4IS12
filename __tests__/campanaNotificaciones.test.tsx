import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { CampanaNotificaciones } from '../src/components/kairos/CampanaNotificaciones';
import { ZONA_TACTIL_MINIMA } from '../src/hooks/useEsMovil';

// UT 1139 · Campana de la cabecera: contador, lista y navegación. Las consultas y el tiempo real se simulan.
jest.setTimeout(30000);

// En el resto de pruebas la campana no consulta nada (jest.setup.js); aquí se usa el hook real
jest.unmock('../src/hooks/useNotificaciones');

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
}));

let mockLista: unknown[] = [];
let mockAvisarCambio: (() => void) | null = null;
const mockObtenerFamilia = jest.fn(async () => mockLista);
const mockObtenerTerapeuta = jest.fn(async () => mockLista);
jest.mock('../src/services/notificacionesService', () => ({
  obtenerNotificacionesDeLaFamilia: (...args: unknown[]) => mockObtenerFamilia(...(args as [])),
  obtenerNotificacionesDeLaTerapeuta: (...args: unknown[]) => mockObtenerTerapeuta(...(args as [])),
}));
jest.mock('../src/services/mensajesService', () => ({
  suscribirseANoLeidos: jest.fn((_c: string, _id: string, alCambiar: () => void) => {
    mockAvisarCambio = alCambiar;
    return () => undefined;
  }),
}));
jest.mock('../src/services/novedadesService', () => ({
  suscribirseANovedades: jest.fn(() => () => undefined),
}));

const MENSAJE = {
  id: 'mensajes-t1',
  tipo: 'mensaje',
  titulo: '2 mensajes nuevos de Terapeuta Uno',
  detalle: 'Hola, ¿cómo ha ido?',
  fecha: '2026-12-08T09:00:00Z',
  destino: { pathname: '/familia/mensajes' },
};
const TAREA = {
  id: 'tarea-a',
  tipo: 'tarea',
  titulo: 'Tarea nueva',
  detalle: 'El Espejo',
  fecha: '2026-12-07T09:00:00Z',
  destino: { pathname: '/familia/tareas', params: { tareaId: 'a' } },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockLista = [];
  mockAvisarCambio = null;
});

describe('UT 1139 · Campana de notificaciones', () => {
  it('con novedades muestra su número sobre la campana', async () => {
    mockLista = [MENSAJE, TAREA];

    await render(<CampanaNotificaciones rol="familia" id="paciente-1" />);

    expect(await screen.findByTestId('campana-contador')).toHaveTextContent('2');
    expect(screen.getByLabelText('Notificaciones, 2 nuevas')).toBeOnTheScreen();
  });

  it('sin novedades no hay número, y al abrirla dice que no hay nada nuevo', async () => {
    await render(<CampanaNotificaciones rol="familia" id="paciente-1" />);
    await act(async () => {});

    expect(screen.queryByTestId('campana-contador')).toBeNull();
    await fireEvent.press(screen.getByTestId('campana-notificaciones'));
    expect(await screen.findByTestId('sin-notificaciones')).toBeOnTheScreen();
  });

  it('al pulsarla se ve la lista y al pulsar una notificación se va a su pantalla', async () => {
    mockLista = [MENSAJE, TAREA];
    await render(<CampanaNotificaciones rol="familia" id="paciente-1" />);
    await screen.findByTestId('campana-contador');

    await fireEvent.press(screen.getByTestId('campana-notificaciones'));
    const filas = await screen.findAllByTestId('notificacion');
    expect(filas).toHaveLength(2);
    expect(screen.getByText('2 mensajes nuevos de Terapeuta Uno')).toBeOnTheScreen();

    await fireEvent.press(filas[1]);

    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/familia/tareas', params: { tareaId: 'a' } });
    expect(screen.queryByTestId('notificacion')).toBeNull();
  });

  it('el número se actualiza solo al llegar o revisarse una novedad, sin recargar', async () => {
    mockLista = [MENSAJE];
    await render(<CampanaNotificaciones rol="familia" id="paciente-1" />);
    expect(await screen.findByTestId('campana-contador')).toHaveTextContent('1');

    mockLista = [MENSAJE, TAREA];
    await act(async () => mockAvisarCambio?.());
    expect(await screen.findByText('2')).toBeOnTheScreen();

    mockLista = [];
    await act(async () => mockAvisarCambio?.());
    await act(async () => {});
    expect(screen.queryByTestId('campana-contador')).toBeNull();
  });

  it('la terapeuta usa su propia consulta, y sin identificador no se consulta nada', async () => {
    await render(<CampanaNotificaciones rol="terapeuta" id="terapeuta-1" />);
    await act(async () => {});
    expect(mockObtenerTerapeuta).toHaveBeenCalledWith('terapeuta-1');
    expect(mockObtenerFamilia).not.toHaveBeenCalled();
  });

  it('la campana mide al menos 44 px', async () => {
    await render(<CampanaNotificaciones rol="familia" id={null} />);

    const estilo = StyleSheet.flatten(screen.getByTestId('campana-notificaciones').props.style);

    expect(estilo.width).toBeGreaterThanOrEqual(ZONA_TACTIL_MINIMA);
    expect(estilo.height).toBeGreaterThanOrEqual(ZONA_TACTIL_MINIMA);
    expect(mockObtenerFamilia).not.toHaveBeenCalled();
  });
});
