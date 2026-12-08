import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import PacientesTerapeuta from '../src/app/terapeuta/pacientes';
import { useEsMovil } from '../src/hooks/useEsMovil';

// UT 1797 · Pacientes de la terapeuta en el móvil: lista y ficha no se ven a la vez (lista → ficha → «← Pacientes»).
// Datos simulados e inventados.
jest.setTimeout(30000);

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
    telefono: '600 000 001',
    telefonoFijo: null,
    tutor1: 'Tutor Uno',
    tutor2: null,
    necesidadesObjetivos: null,
  },
  completadas: 3,
  pendientes: 2,
  sesionesAtendidas: 4,
  historial: [],
  notas: [],
});

jest.mock('../src/services/pacientesTerapeutaService', () => ({
  ...jest.requireActual('../src/services/pacientesTerapeutaService'),
  obtenerListadoPacientes: jest.fn(async () => mockLista),
  obtenerFichaPaciente: jest.fn(async (id: string) => mockFichaDe(id)),
  actualizarDatosPaciente: jest.fn(),
  obtenerArchivados: jest.fn(async () => []),
  obtenerOtrasTerapeutas: jest.fn(async () => []),
  traspasarPaciente: jest.fn(),
}));

jest.mock('../src/services/practicasService', () => ({
  obtenerModulos: jest.fn(async () => []),
  crearPractica: jest.fn(),
}));

jest.mock('../src/services/modulosPacienteService', () => ({
  obtenerModulosAsignadosAPaciente: jest.fn(async () => []),
  asignarModuloAPaciente: jest.fn(),
  desasignarModuloDePaciente: jest.fn(),
}));

jest.mock('../src/services/pacientesService', () => ({
  ...jest.requireActual('../src/services/pacientesService'),
  crearPaciente: jest.fn(),
}));

describe('Pacientes · versión móvil', () => {
  beforeEach(() => (useEsMovil as jest.Mock).mockReturnValue(true));
  afterEach(() => (useEsMovil as jest.Mock).mockReturnValue(false));

  it('al abrir solo se ve la lista: ninguna ficha ni botón de volver', async () => {
    await render(<PacientesTerapeuta />);

    expect(await screen.findAllByTestId('paciente-listado')).toHaveLength(2);
    expect(screen.queryByTestId('ficha-paciente')).toBeNull();
    expect(screen.queryByTestId('volver-a-pacientes')).toBeNull();
  });

  it('al pulsar un paciente se ve su ficha en lugar de la lista, y «← Pacientes» devuelve a la lista', async () => {
    await render(<PacientesTerapeuta />);
    const tarjetas = await screen.findAllByTestId('paciente-listado');

    await fireEvent.press(tarjetas[1]);

    expect(await screen.findByText('Niña Dos Apellido')).toBeOnTheScreen();
    expect(screen.getByTestId('volver-a-pacientes')).toBeOnTheScreen();
    expect(screen.queryByTestId('paciente-listado')).toBeNull();

    await fireEvent.press(screen.getByTestId('volver-a-pacientes'));

    expect(await screen.findAllByTestId('paciente-listado')).toHaveLength(2);
    expect(screen.queryByTestId('ficha-paciente')).toBeNull();
  });

  it('las tarjetas no se marcan como «Seleccionado» (no hay ficha al lado)', async () => {
    await render(<PacientesTerapeuta />);
    await screen.findAllByTestId('paciente-listado');

    expect(screen.queryByText('Seleccionado')).toBeNull();
  });
});
