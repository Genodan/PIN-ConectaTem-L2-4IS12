import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NavegacionFamilia } from '../src/components/kairos/NavegacionFamilia';
import MensajesTerapeutaScreen from '../src/app/terapeuta/mensajes';

// UT 1139 · Indicadores de «mensajes nuevos». La base de datos y el tiempo real se simulan.
jest.setTimeout(30000);

// En el resto de pruebas el indicador se sustituye por «sin mensajes» (jest.setup.js); aquí se usa el real
jest.unmock('../src/hooks/useMensajesNoLeidos');

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ terapeutaId: 'terapeuta-1' }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));

// Mensajes sin leer en la «base de datos» y aviso de cambio que el test puede disparar (el tiempo real)
let mockSinLeerFamilia: Record<string, number> = {};
let mockSinLeerTerapeuta: Record<string, number> = {};
let mockAvisarCambio: (() => void) | null = null;

jest.mock('../src/services/mensajesService', () => ({
  ...jest.requireActual('../src/services/mensajesService'),
  obtenerNoLeidosDeLaFamilia: jest.fn(async () => ({ ...mockSinLeerFamilia })),
  obtenerNoLeidosDeLaTerapeuta: jest.fn(async () => ({ ...mockSinLeerTerapeuta })),
  suscribirseANoLeidos: jest.fn((_columna: string, _id: string, alCambiar: () => void) => {
    mockAvisarCambio = alCambiar;
    return () => {
      mockAvisarCambio = null;
    };
  }),
  obtenerMensajes: jest.fn(async () => []),
  suscribirseAMensajes: jest.fn(() => () => undefined),
  // Abrir una conversación marca sus mensajes como leídos: se simula en la «base de datos» y se avisa del cambio
  marcarComoLeidos: jest.fn(async (pacienteId: string, _terapeutaId: string, lector: string) => {
    if (lector === 'terapeuta') delete mockSinLeerTerapeuta[pacienteId];
    else mockSinLeerFamilia = {};
    mockAvisarCambio?.();
  }),
  obtenerConversacionesDeLaTerapeuta: jest.fn(async () => [
    { pacienteId: 'paciente-1', nombreNino: 'Paciente 1', nombreFamilia: 'Familia 1', ultimoMensaje: null },
    { pacienteId: 'paciente-2', nombreNino: 'Paciente 2', nombreFamilia: 'Familia 2', ultimoMensaje: null },
  ]),
}));

const { marcarComoLeidos } = jest.requireMock('../src/services/mensajesService');

beforeEach(() => {
  jest.clearAllMocks();
  mockSinLeerFamilia = {};
  mockSinLeerTerapeuta = {};
  mockAvisarCambio = null;
});

describe('UT 1139 · Familia: punto en «Mi terapeuta»', () => {
  it('con mensajes de la terapeuta sin leer, el icono de mensajería muestra un punto', async () => {
    mockSinLeerFamilia = { 'terapeuta-actual': 2 };

    await render(<NavegacionFamilia activa="inicio" pacienteId="paciente-1" />);

    expect(await screen.findByTestId('indicador-mensajes-nuevos')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mi terapeuta, mensajes nuevos')).toBeOnTheScreen();
  });

  it('sin mensajes sin leer, no hay punto', async () => {
    await render(<NavegacionFamilia activa="inicio" pacienteId="paciente-1" />);

    // Se deja pasar la carga de los indicadores antes de comprobar que no ha aparecido nada
    await act(async () => {});
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();
  });

  it('el punto aparece solo al llegar un mensaje y desaparece al leerlo, sin recargar la pantalla', async () => {
    await render(<NavegacionFamilia activa="tareas" pacienteId="paciente-1" />);
    await act(async () => {});
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();

    // Llega un mensaje de la terapeuta (aviso de tiempo real)
    mockSinLeerFamilia = { 'terapeuta-actual': 1 };
    await act(async () => mockAvisarCambio?.());
    expect(await screen.findByTestId('indicador-mensajes-nuevos')).toBeOnTheScreen();

    // La familia lo lee
    mockSinLeerFamilia = {};
    await act(async () => mockAvisarCambio?.());
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();
  });

  it('sin paciente elegido no se consulta nada ni se muestra el punto', async () => {
    await render(<NavegacionFamilia activa="inicio" pacienteId={null} />);

    await act(async () => {});
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();
    expect(mockAvisarCambio).toBeNull();
  });
});

describe('UT 1139 · Terapeuta: listado de conversaciones', () => {
  it('solo el chat con mensajes nuevos aparece resaltado, con punto y contador exacto', async () => {
    mockSinLeerTerapeuta = { 'paciente-1': 2 };

    await render(<MensajesTerapeutaScreen />);

    const conversaciones = await screen.findAllByTestId('conversacion-paciente');
    expect(await screen.findByTestId('contador-mensajes-nuevos')).toHaveTextContent('2');
    expect(screen.getAllByTestId('punto-mensajes-nuevos')).toHaveLength(1);
    // El del paciente 2, sin mensajes nuevos, se muestra sin indicadores
    expect(screen.getByLabelText('Paciente 1, 2 mensajes nuevos')).toBeOnTheScreen();
    expect(conversaciones).toHaveLength(2);
  });

  it('al abrir la conversación se marcan como leídos y el punto y el contador desaparecen de la lista', async () => {
    mockSinLeerTerapeuta = { 'paciente-1': 2 };
    await render(<MensajesTerapeutaScreen />);
    await screen.findByTestId('contador-mensajes-nuevos');

    await fireEvent.press(screen.getAllByTestId('conversacion-paciente')[0]);

    expect(marcarComoLeidos).toHaveBeenCalledWith('paciente-1', 'terapeuta-1', 'terapeuta');

    // Al volver al listado ya no queda ningún indicador
    await fireEvent.press(await screen.findByText('← Todas las conversaciones'));
    await act(async () => {});
    expect(screen.queryByTestId('contador-mensajes-nuevos')).toBeNull();
    expect(screen.queryByTestId('punto-mensajes-nuevos')).toBeNull();
  });

  it('si escriben dos familias a la vez, cada conversación lleva su propio contador', async () => {
    mockSinLeerTerapeuta = { 'paciente-1': 2, 'paciente-2': 1 };

    await render(<MensajesTerapeutaScreen />);

    const contadores = await screen.findAllByTestId('contador-mensajes-nuevos');
    expect(contadores.map((c) => c.props.children)).toEqual([2, 1]);
  });

  it('un mensaje nuevo con el listado abierto actualiza el contador sin recargar', async () => {
    await render(<MensajesTerapeutaScreen />);
    await screen.findAllByTestId('conversacion-paciente');
    expect(screen.queryByTestId('contador-mensajes-nuevos')).toBeNull();

    mockSinLeerTerapeuta = { 'paciente-2': 1 };
    await act(async () => mockAvisarCambio?.());

    expect(await screen.findByTestId('contador-mensajes-nuevos')).toHaveTextContent('1');
  });
});
