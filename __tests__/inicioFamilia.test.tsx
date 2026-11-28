import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import InicioFamilia from '../src/app/familia/index';
import { PracticaFamilia } from '../src/services/panelFamiliaService';

// Pruebas de la nueva interfaz KAIRÓS · Inicio de la familia (Figma: «INICIO - FAMILIA»).
jest.setTimeout(30000);

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn(), canGoBack: () => true }),
}));

const PACIENTES = [
  { id: 'hugo', nombre_nino: 'Hugo', nombre_familia: 'Álvarez' },
];

const PRACTICAS: PracticaFamilia[] = [
  {
    id: 't-pendiente-reciente',
    estado: 'pendientes',
    fecha_asignacion: '2026-11-12T10:00:00Z',
    fecha_envio: null,
    instrucciones: 'Imitar gestos frente al espejo',
    modulos: {
      id: 'mod-espejo',
      titulo: 'El espejo',
      objetivo: 'Reconocimiento corporal y conciencia propia',
      video_guia_url: null,
      ideas_materiales: null,
    },
    feedback: null,
  },
  {
    id: 't-pendiente-antigua',
    estado: 'pendientes',
    fecha_asignacion: '2026-11-08T17:00:00Z',
    fecha_envio: null,
    instrucciones: 'Respirar despacio con el reloj',
    modulos: {
      id: 'mod-calma',
      titulo: 'El reloj de la calma',
      objetivo: 'Autorregulación emocional',
      video_guia_url: null,
      ideas_materiales: null,
    },
    feedback: null,
  },
  {
    id: 't-completada',
    estado: 'evaluada',
    fecha_asignacion: '2026-11-05T09:00:00Z',
    fecha_envio: '2026-11-06T12:00:00Z',
    instrucciones: 'Juego personalizado con bloques',
    modulos: {
      id: 'mod-custom-1',
      titulo: 'Torre de bloques personalizada',
      objetivo: 'Coordinación y turnos',
      video_guia_url: null,
      ideas_materiales: null,
    },
    feedback: {
      id: 'fb-1',
      audio_url: null,
      enviado_en: '2026-11-07T10:00:00Z',
      fecha_evaluacion: '2026-11-07T10:00:00Z',
      insignia: '⭐ Genial',
      transcripcion: null,
      resumen_estructurado: null,
      resumen_aprobado: true,
      resumen_escrito: 'Muy bien',
    },
  },
];

jest.mock('../src/services/tareasService', () => ({
  obtenerTodosLosPacientes: jest.fn(async () => PACIENTES),
  enviarPractica: jest.fn(),
}));

jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: jest.fn(async () => PRACTICAS),
}));

jest.mock('../src/services/inicioFamiliaService', () => ({
  ...jest.requireActual('../src/services/inicioFamiliaService'),
  obtenerInfoExtraPaciente: jest.fn(async () => ({
    nombreCompleto: 'Hugo Álvarez',
    nombreTerapeuta: 'Elena Martínez',
  })),
}));

describe('Nueva interfaz KAIRÓS · Panel principal de la familia', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('muestra cabecera, saludo, banner «Para hacer hoy» con la tarea pendiente más antigua y las tres métricas', async () => {
    await render(<InicioFamilia />);

    expect(await screen.findByText('Hola, familia')).toBeOnTheScreen();
    expect(screen.getByText('Hoy damos un paso más con Hugo.')).toBeOnTheScreen();
    expect(screen.getByText('Espacio Familia')).toBeOnTheScreen();
    expect(screen.getByText('Hugo Álvarez')).toBeOnTheScreen();

    // Banner principal prioriza la tarea pendiente más antigua (por orden de llegada)
    const banner = screen.getByTestId('banner-para-hacer-hoy');
    expect(within(banner).getByText('Para hacer hoy')).toBeOnTheScreen();
    expect(within(banner).getByText('El reloj de la calma')).toBeOnTheScreen();
    expect(within(banner).getByText(/Asignada por Elena Martínez/)).toBeOnTheScreen();

    // 3 tarjetas de métricas
    expect(screen.getByLabelText('1 Tareas completadas')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 Tareas pendientes')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 Logros')).toBeOnTheScreen();
  });

  it('en «Tu semana, paso a paso» lista las tareas sin hacer por orden de llegada (más antigua primero)', async () => {
    await render(<InicioFamilia />);
    await screen.findByText('Tu semana, paso a paso');

    const items = screen.getAllByTestId('item-tu-semana');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Practicar El reloj de la calma.')).toBeOnTheScreen();
    expect(within(items[1]).getByText('Practicar El espejo.')).toBeOnTheScreen();
  });

  it('en «Mis módulos» muestra solo los módulos con tareas del paciente; al pasar el ratón muestra su patrón y cambia la flecha a negro', async () => {
    await render(<InicioFamilia />);
    await screen.findByTestId('bloque-mis-modulos');

    const bloqueModulos = screen.getByTestId('bloque-mis-modulos');
    // Solo los 3 módulos con tareas (uno personalizado incluido), nunca módulos sin tareas
    expect(within(bloqueModulos).getByText('El espejo')).toBeOnTheScreen();
    expect(within(bloqueModulos).getByText('El reloj de la calma')).toBeOnTheScreen();
    expect(within(bloqueModulos).getByText('Torre de bloques personalizada')).toBeOnTheScreen();
    expect(within(bloqueModulos).queryByText('Manos a la obra')).toBeNull();

    // Antes del hover: ni patrón ni flecha negra
    const tarjetaCustom = screen.getByTestId('tarjeta-modulo-familia-mod-custom-1');
    const flechaCustom = screen.getByTestId('flecha-modulo-familia-mod-custom-1');
    expect(screen.queryByTestId('patron-hover-modulo-mod-custom-1')).toBeNull();
    expect(flechaCustom.props.accessibilityState?.selected).toBe(false);

    // Al pasar el ratón por encima de un módulo personalizado: aparece su patrón al azar y la flecha pasa a negro
    await fireEvent(tarjetaCustom, 'hoverIn');
    expect(screen.getByTestId('patron-hover-modulo-mod-custom-1')).toBeOnTheScreen();
    expect(screen.getByTestId('flecha-modulo-familia-mod-custom-1').props.accessibilityState?.selected).toBe(true);

    // Al salir el ratón: desaparece el patrón y la flecha vuelve a verde
    await fireEvent(tarjetaCustom, 'hoverOut');
    expect(screen.queryByTestId('patron-hover-modulo-mod-custom-1')).toBeNull();
    expect(screen.getByTestId('flecha-modulo-familia-mod-custom-1').props.accessibilityState?.selected).toBe(false);
  });

  it('el selector inferior navega a «Mis tareas» y «Mi terapeuta» (mensajería), y «Continuar tarea» abre la tarea', async () => {
    await render(<InicioFamilia />);
    await screen.findByText('Hola, familia');

    await fireEvent.press(screen.getByTestId('boton-continuar-tarea'));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/familia/tareas',
      params: { tareaId: 't-pendiente-antigua' },
    });

    await fireEvent.press(screen.getByTestId('pestana-familia-tareas'));
    expect(mockReplace).toHaveBeenCalledWith('/familia/tareas');

    await fireEvent.press(screen.getByTestId('pestana-familia-terapeuta'));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/familia/mensajes',
      params: { pacienteId: 'hugo' },
    });

    // Indicador deslizante de la barra inferior y clic en el logo Kairós hacia el inicio de la app
    expect(screen.getByTestId('indicador-navegacion-familia')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('logo-cabecera-familia'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });
});
