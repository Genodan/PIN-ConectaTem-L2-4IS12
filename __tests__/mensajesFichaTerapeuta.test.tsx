import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { colores } from '../src/tema/kairos';
import PacientesTerapeuta from '../src/app/terapeuta/pacientes';

// UT 1139 · Mensajes con la familia dentro de la ficha del paciente (terapeuta), con sus indicadores de «mensajes nuevos».
// La base de datos y el tiempo real se simulan: no se tocan datos reales.
jest.setTimeout(30000);

// En el resto de pruebas el indicador se sustituye por «sin mensajes» (jest.setup.js); aquí se usa el real
jest.unmock('../src/hooks/useMensajesNoLeidos');

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('../src/sesion/SesionTerapeuta', () => ({
  useSesionTerapeuta: () => ({
    terapeutas: [{ id: 'terapeuta-1', nombre: 'Terapeuta Uno' }],
    terapeutaActual: 'terapeuta-1',
    nombreActual: 'Terapeuta Uno',
    cargando: false,
    elegirTerapeuta: jest.fn(),
    datosVersion: 0,
    alCambiarDatos: jest.fn(),
  }),
}));

const mockLista = [
  { id: 'p1', nombre: 'Niño Uno', identificador: '11111111', progresoSemanal: 25, ultimaActividad: null },
  { id: 'p2', nombre: 'Niña Dos', identificador: '22222222', progresoSemanal: 50, ultimaActividad: null },
];
const mockFichaDe = (id: string) => ({
  datos: {
    id,
    nombreNino: id === 'p1' ? 'Niño' : 'Niña',
    apellidos: id === 'p1' ? 'Uno Apellido' : 'Dos Apellido',
    fechaNacimiento: '2023-06-23',
    identificador: id === 'p1' ? '11111111' : '22222222',
    email: null,
    telefono: null,
    telefonoFijo: null,
    tutor1: null,
    tutor2: null,
    necesidadesObjetivos: null,
  },
  completadas: 0,
  pendientes: 0,
  sesionesAtendidas: 0,
  historial: [],
  notas: [],
});
jest.mock('../src/services/pacientesTerapeutaService', () => ({
  ...jest.requireActual('../src/services/pacientesTerapeutaService'),
  obtenerListadoPacientes: jest.fn(async () => mockLista),
  obtenerFichaPaciente: jest.fn(async (id: string) => mockFichaDe(id)),
  obtenerArchivados: jest.fn(async () => []),
}));
jest.mock('../src/services/practicasService', () => ({ obtenerModulos: jest.fn(async () => []) }));
jest.mock('../src/services/modulosPacienteService', () => ({
  obtenerModulosAsignadosAPaciente: jest.fn(async () => []),
  asignarModuloAPaciente: jest.fn(),
  desasignarModuloDePaciente: jest.fn(),
}));

// Mensajes sin leer en la «base de datos» y avisos de cambio (tiempo real) que el test puede disparar
let mockSinLeer: Record<string, number> = {};
const mockOyentes = new Set<() => void>();
const mockAvisarCambio = () => mockOyentes.forEach((oyente) => oyente());

jest.mock('../src/services/mensajesService', () => ({
  ...jest.requireActual('../src/services/mensajesService'),
  obtenerNoLeidosDeLaTerapeuta: jest.fn(async () => ({ ...mockSinLeer })),
  suscribirseANoLeidos: jest.fn((_columna: string, _id: string, alCambiar: () => void) => {
    mockOyentes.add(alCambiar);
    return () => mockOyentes.delete(alCambiar);
  }),
  // Abrir la conversación marca como leídos los mensajes de esa familia y avisa del cambio
  marcarComoLeidos: jest.fn(async (pacienteId: string) => {
    delete mockSinLeer[pacienteId];
    mockAvisarCambio();
  }),
  obtenerMensajes: jest.fn(async () => []),
  suscribirseAMensajes: jest.fn(() => () => undefined),
}));
const { marcarComoLeidos } = jest.requireMock('../src/services/mensajesService');

beforeEach(() => {
  jest.clearAllMocks();
  mockSinLeer = {};
  mockOyentes.clear();
});

const abrirPacientes = async () => {
  await render(<PacientesTerapeuta />);
  await screen.findByTestId('ficha-paciente');
  await act(async () => {}); // deja que terminen de cargar los indicadores
};
const tarjetaDe = (nombre: string) => screen.getAllByTestId('paciente-listado').find((t) => within(t).queryByText(nombre))!;

describe('UT 1139 · Mensajes dentro de la ficha del paciente', () => {
  it('con mensajes nuevos de una familia: punto en «Pacientes», tarjeta resaltada con contador exacto y botón «Mensajes» con contador', async () => {
    mockSinLeer = { p1: 2 };

    await abrirPacientes();

    // Barra de navegación
    expect(screen.getByTestId('indicador-mensajes-nuevos')).toBeOnTheScreen();
    expect(screen.getByLabelText('Pacientes, mensajes nuevos')).toBeOnTheScreen();
    // Listado: el paciente 1 con punto y «2»; el paciente 2, sin indicadores
    expect(within(tarjetaDe('Niño Uno')).getByTestId('mensajes-listado-contador')).toHaveTextContent('2');
    expect(within(tarjetaDe('Niño Uno')).getByTestId('mensajes-listado-punto')).toBeOnTheScreen();
    expect(within(tarjetaDe('Niña Dos')).queryByTestId('mensajes-listado-punto')).toBeNull();
    // Ficha del paciente 1 (la elegida por defecto)
    expect(screen.getByTestId('mensajes-ficha-contador')).toHaveTextContent('2');
  });

  it('sin mensajes nuevos no hay ningún indicador, pero el botón «Mensajes» sigue disponible', async () => {
    await abrirPacientes();

    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();
    expect(screen.queryByTestId('mensajes-listado-punto')).toBeNull();
    expect(screen.queryByTestId('mensajes-ficha-punto')).toBeNull();
    expect(screen.getByTestId('boton-mensajes-paciente')).toBeOnTheScreen();
  });

  it.each([
    ['sin mensajes nuevos, en verde', {}, colores.verde],
    ['con mensajes nuevos, en naranja', { p1: 2 }, colores.naranja],
  ])('al pasar el ratón por «Mensajes» se invierten los colores: %s', async (_caso, sinLeer, color) => {
    mockSinLeer = sinLeer as typeof mockSinLeer;
    await abrirPacientes();
    const boton = () => screen.getByTestId('boton-mensajes-paciente');
    expect(boton()).toHaveStyle({ borderColor: color, backgroundColor: colores.blanco });

    await fireEvent(boton(), 'hoverIn');
    expect(boton()).toHaveStyle({ borderColor: color, backgroundColor: color });
    expect(within(boton()).getByText('Mensajes')).toHaveStyle({ color: colores.blanco });

    await fireEvent(boton(), 'hoverOut');
    expect(boton()).toHaveStyle({ backgroundColor: colores.blanco });
  });

  it('abrir la ficha no marca los mensajes como leídos: solo se leen al abrir «Mensajes»', async () => {
    mockSinLeer = { p1: 2 };

    await abrirPacientes();

    expect(marcarComoLeidos).not.toHaveBeenCalled();
    expect(screen.getByTestId('mensajes-ficha-contador')).toHaveTextContent('2');
  });

  it('al abrir «Mensajes» se marcan como leídos y desaparecen el contador, el punto de la tarjeta y el de la barra', async () => {
    mockSinLeer = { p1: 2 };
    await abrirPacientes();

    await fireEvent.press(screen.getByTestId('boton-mensajes-paciente'));

    // Se abre la conversación con la familia de ese paciente
    expect(await screen.findByTestId('mensajes-del-paciente')).toBeOnTheScreen();
    expect(screen.getByText('Familia de Niño')).toBeOnTheScreen();
    expect(marcarComoLeidos).toHaveBeenCalledWith('p1', 'terapeuta-1', 'terapeuta');

    await act(async () => {});
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();
    expect(screen.queryByTestId('mensajes-listado-punto')).toBeNull();
    expect(screen.queryByTestId('mensajes-ficha-punto')).toBeNull();
  });

  it('con varias familias escribiendo, cada paciente lleva su contador y el punto de la barra se mantiene hasta leerlos todos', async () => {
    mockSinLeer = { p1: 2, p2: 1 };
    await abrirPacientes();

    expect(within(tarjetaDe('Niño Uno')).getByTestId('mensajes-listado-contador')).toHaveTextContent('2');
    expect(within(tarjetaDe('Niña Dos')).getByTestId('mensajes-listado-contador')).toHaveTextContent('1');

    // Se lee solo la conversación del paciente 1: el punto de la barra sigue por el paciente 2
    await fireEvent.press(screen.getByTestId('boton-mensajes-paciente'));
    await screen.findByTestId('mensajes-del-paciente');
    await act(async () => {});
    expect(screen.queryByTestId('mensajes-listado-punto')).toBeTruthy();
    expect(within(tarjetaDe('Niño Uno')).queryByTestId('mensajes-listado-punto')).toBeNull();
    expect(within(tarjetaDe('Niña Dos')).getByTestId('mensajes-listado-contador')).toHaveTextContent('1');
    expect(screen.getByTestId('indicador-mensajes-nuevos')).toBeOnTheScreen();
  });

  it('un mensaje nuevo con la pantalla abierta actualiza los indicadores sin recargar', async () => {
    await abrirPacientes();
    expect(screen.queryByTestId('indicador-mensajes-nuevos')).toBeNull();

    mockSinLeer = { p2: 1 };
    await act(async () => mockAvisarCambio());

    expect(await screen.findByTestId('indicador-mensajes-nuevos')).toBeOnTheScreen();
    expect(within(tarjetaDe('Niña Dos')).getByTestId('mensajes-listado-contador')).toHaveTextContent('1');
  });
});
