import { Alert } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import MisTareasFamilia from '../src/app/familia/tareas';
import { PracticaFamilia } from '../src/services/panelFamiliaService';
import { filtrarPracticas, pestanaDePractica } from '../src/components/kairos/ListaTareasFamilia';

// Nueva interfaz (KAIRÓS) · Lista de «Mis tareas» de la familia: pestañas por estado, buscador,
// filtro por módulo (desde «Mis módulos» del inicio) y «Tarea #N». Base de datos simulada, datos inventados.
jest.setTimeout(30000);

let mockParametros: { tareaId?: string; moduloId?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParametros,
}));
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, didJustFinish: false, currentTime: 0, duration: 0 }),
}));
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('../src/services/tareasService', () => ({
  obtenerTodosLosPacientes: jest.fn(async () => [{ id: 'p1', nombre_nino: 'Niño', nombre_familia: 'Familia' }]),
  enviarPractica: jest.fn(),
}));
jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: jest.fn(),
}));
const { obtenerPracticasDelPaciente } = jest.requireMock('../src/services/panelFamiliaService');

const VISTO = '2026-12-01T10:00:00Z';
const modulo = (id: string, titulo: string) => ({ id, titulo, objetivo: null, video_guia_url: null, ideas_materiales: null });
const practica = (id: string, estado: string, asignada: string, mod: ReturnType<typeof modulo>, extra: Partial<PracticaFamilia> = {}): PracticaFamilia => ({
  id,
  estado,
  fecha_asignacion: asignada,
  fecha_envio: estado === 'pendientes' ? null : asignada,
  visto_por_familia_en: VISTO,
  modulos: mod,
  feedback: null,
  ...extra,
});

const ESPEJO = modulo('m-espejo', 'El Espejo');
const MANOS = modulo('m-manos', 'Manos a la Obra');
const PRACTICAS = [
  practica('p-espejo', 'pendientes', '2026-11-20T10:00:00Z', ESPEJO, { instrucciones: 'Imitar gestos con las manos' }),
  practica('p-manos', 'pendientes', '2026-11-10T10:00:00Z', MANOS),
  practica('e-espejo', 'completada', '2026-11-01T10:00:00Z', ESPEJO),
];

const titulos = () =>
  screen.getAllByTestId('tarjeta-practica').map((t) => within(t).getByTestId('titulo-tarjeta-practica').props.children as string);

const abrir = async (practicas: PracticaFamilia[] = PRACTICAS) => {
  obtenerPracticasDelPaciente.mockResolvedValue(practicas);
  await render(<MisTareasFamilia />);
  await screen.findByTestId('lista-mis-tareas');
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = {};
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('«Mis tareas» de la familia (KAIRÓS)', () => {
  it('PA-1: la familia ve sus tareas pendientes al entrar, con su número de tarea y los totales de cada pestaña', async () => {
    await abrir();

    expect(screen.getByRole('header', { name: 'Mis tareas' })).toBeOnTheScreen();
    expect(screen.getByText('Pendientes · 2')).toBeOnTheScreen();
    expect(screen.getByText('Enviadas · 1')).toBeOnTheScreen();
    expect(screen.getByText('Con feedback · 0')).toBeOnTheScreen();
    expect(titulos()).toEqual(['El Espejo', 'Manos a la Obra']);
    // «Tarea #N»: orden de encargo entre todas las prácticas del niño (la enviada es la #1)
    expect(within(screen.getAllByTestId('tarjeta-practica')[0]).getByText('Tarea #3')).toBeOnTheScreen();
  });

  it('PA-2: al llegar desde «Mis módulos» solo se ven las prácticas de ese módulo, y se puede quitar el filtro', async () => {
    mockParametros = { moduloId: 'm-manos' };
    await abrir();

    expect(within(screen.getByTestId('filtro-modulo')).getByText('Manos a la Obra')).toBeOnTheScreen();
    expect(titulos()).toEqual(['Manos a la Obra']);
    expect(screen.getByText('Pendientes · 1')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('quitar-filtro-modulo'));
    expect(screen.queryByTestId('filtro-modulo')).toBeNull();
    expect(titulos()).toEqual(['El Espejo', 'Manos a la Obra']);
  });

  it('PA-3: si el módulo elegido no tiene pendientes, se abre la primera pestaña que tenga prácticas suyas', async () => {
    mockParametros = { moduloId: 'm-espejo' };
    await abrir([PRACTICAS[1], PRACTICAS[2]]);

    expect(screen.getByTestId('pestana-tareas-enviadas').props.accessibilityState.selected).toBe(true);
    expect(titulos()).toEqual(['El Espejo']);
  });

  it('PA-4: el buscador filtra por módulo o por las instrucciones, sin mayúsculas ni tildes', async () => {
    await abrir();

    await fireEvent.changeText(screen.getByLabelText('Buscar por módulo o instrucciones'), 'OBRA');
    expect(titulos()).toEqual(['Manos a la Obra']);

    await fireEvent.changeText(screen.getByLabelText('Buscar por módulo o instrucciones'), 'gestos');
    expect(titulos()).toEqual(['El Espejo']);

    await fireEvent.changeText(screen.getByLabelText('Buscar por módulo o instrucciones'), 'nada que ver');
    expect(screen.getByText('Ninguna práctica coincide con la búsqueda.')).toBeOnTheScreen();
  });

  it('PA-5: las pendientes con el plazo vencido van al final y se señalan', async () => {
    await abrir([
      practica('vencida', 'pendientes', '2026-11-25T10:00:00Z', ESPEJO, { fecha_limite: '2020-01-01' }),
      practica('a-tiempo', 'pendientes', '2026-11-01T10:00:00Z', MANOS),
    ]);

    expect(titulos()).toEqual(['Manos a la Obra', 'El Espejo']);
    expect(within(screen.getAllByTestId('tarjeta-practica')[1]).getByText('Plazo vencido')).toBeOnTheScreen();
  });

  it('PA-6: cada pestaña vacía lo explica con su propio mensaje', async () => {
    await abrir([PRACTICAS[2]]);

    expect(screen.getByText('No tenéis tareas pendientes. ¡Buen trabajo!')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('pestana-tareas-feedback'));
    expect(screen.getByText('Todavía no hay feedback de vuestra terapeuta.')).toBeOnTheScreen();
  });
});

describe('Lista de «Mis tareas» · funciones', () => {
  it('cada práctica va a la pestaña de su estado', () => {
    expect(pestanaDePractica(PRACTICAS[0])).toBe('pendientes');
    expect(pestanaDePractica(PRACTICAS[2])).toBe('enviadas');
    expect(pestanaDePractica({ ...PRACTICAS[2], estado: 'evaluada' })).toBe('feedback');
  });

  it('el buscador sin texto deja la lista igual', () => {
    expect(filtrarPracticas(PRACTICAS, '   ')).toEqual(PRACTICAS);
    expect(filtrarPracticas(PRACTICAS, 'espéjo')).toEqual([PRACTICAS[0], PRACTICAS[2]]);
  });
});
