import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { NavegacionFamilia } from '../src/components/kairos/NavegacionFamilia';
import { NavegacionTerapeuta } from '../src/components/kairos/NavegacionTerapeuta';

// UT 1139 · Puntos de «novedades» en las barras de navegación. Las consultas y el tiempo real se simulan.
jest.setTimeout(30000);

// En el resto de pruebas el indicador se sustituye por «sin novedades» (jest.setup.js); aquí se usa el real
jest.unmock('../src/hooks/useNovedadesDePracticas');

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));

let mockNovedadesFamilia = 0;
let mockEntregasNuevas = 0;
let mockAvisarCambio: (() => void) | null = null;

jest.mock('../src/services/novedadesService', () => ({
  contarNovedadesDeLaFamilia: jest.fn(async () => mockNovedadesFamilia),
  contarEntregasNuevasDeLaTerapeuta: jest.fn(async () => mockEntregasNuevas),
  suscribirseANovedades: jest.fn((_columna: string, _id: string, alCambiar: () => void) => {
    mockAvisarCambio = alCambiar;
    return () => {
      mockAvisarCambio = null;
    };
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockNovedadesFamilia = 0;
  mockEntregasNuevas = 0;
  mockAvisarCambio = null;
});

describe('UT 1139 · Familia: punto en «Mis tareas»', () => {
  it('con una tarea o un feedback sin ver, la pestaña «Mis tareas» muestra un punto', async () => {
    mockNovedadesFamilia = 2;

    await render(<NavegacionFamilia activa="inicio" pacienteId="paciente-1" />);

    expect(await screen.findByTestId('indicador-novedades-tareas')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mis tareas, novedades')).toBeOnTheScreen();
    // Es independiente del de mensajes
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();
  });

  it('sin novedades no hay punto', async () => {
    await render(<NavegacionFamilia activa="inicio" pacienteId="paciente-1" />);

    await act(async () => {});
    expect(screen.queryByTestId('indicador-novedades-tareas')).toBeNull();
  });

  it('el punto aparece solo al llegar una tarea y desaparece al abrirla, sin recargar la pantalla', async () => {
    await render(<NavegacionFamilia activa="inicio" pacienteId="paciente-1" />);
    await act(async () => {});
    expect(screen.queryByTestId('indicador-novedades-tareas')).toBeNull();

    mockNovedadesFamilia = 1; // la terapeuta asigna una tarea
    await act(async () => mockAvisarCambio?.());
    expect(await screen.findByTestId('indicador-novedades-tareas')).toBeOnTheScreen();

    mockNovedadesFamilia = 0; // la familia la abre
    await act(async () => mockAvisarCambio?.());
    expect(screen.queryByTestId('indicador-novedades-tareas')).toBeNull();
  });
});

describe('UT 1139 · Terapeuta: punto en «Evidencias»', () => {
  it('con una práctica enviada sin abrir, la pestaña «Evidencias» muestra un punto', async () => {
    mockEntregasNuevas = 1;

    await render(<NavegacionTerapeuta activa="inicio" terapeutaId="terapeuta-1" />);

    expect(await screen.findByTestId('indicador-entregas-nuevas')).toBeOnTheScreen();
    expect(screen.getByLabelText('Evidencias, entregas nuevas')).toBeOnTheScreen();
  });

  it('el punto desaparece al abrir la entrega y vuelve a aparecer con la siguiente', async () => {
    mockEntregasNuevas = 1;
    await render(<NavegacionTerapeuta activa="evidencias" terapeutaId="terapeuta-1" />);
    await screen.findByTestId('indicador-entregas-nuevas');

    mockEntregasNuevas = 0;
    await act(async () => mockAvisarCambio?.());
    expect(screen.queryByTestId('indicador-entregas-nuevas')).toBeNull();

    mockEntregasNuevas = 1;
    await act(async () => mockAvisarCambio?.());
    expect(await screen.findByTestId('indicador-entregas-nuevas')).toBeOnTheScreen();
  });

  it('sin terapeuta elegida no se consulta nada ni se muestra el punto', async () => {
    mockEntregasNuevas = 3;

    await render(<NavegacionTerapeuta activa="inicio" terapeutaId={null} />);

    await act(async () => {});
    expect(screen.queryByTestId('indicador-entregas-nuevas')).toBeNull();
    expect(mockAvisarCambio).toBeNull();
  });
});
