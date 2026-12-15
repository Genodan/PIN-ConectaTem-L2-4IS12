import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';

import InicioFamilia from '../src/app/familia/tareas';
import { PracticaFamilia } from '../src/services/panelFamiliaService';

// UT 1764 · Pantalla de una práctica de la familia (Figma: «Ejercicio - familia»):
// tarjeta del material a la izquierda y pestañas «Tarea» y «Feedback» a la derecha.
// La base de datos se simula: no se tocan datos reales de Supabase.
jest.setTimeout(30000);

// Parámetros de la ruta (como cuando se llega desde «Inicio» pulsando una tarea)
let mockParametros: { tareaId?: string } = {};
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
  obtenerTodosLosPacientes: jest.fn(async () => [{ id: 'p1', nombre_nino: 'Paciente', nombre_familia: 'Familia' }]),
  enviarPractica: jest.fn(),
}));
jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: jest.fn(),
}));
// Se sustituye el feedback por una marca: aquí solo importa en qué pestaña aparece
jest.mock('../src/components/FeedbackDePractica', () => {
  const { Text } = jest.requireActual('react-native');
  return { FeedbackDePractica: () => <Text>FEEDBACK VISIBLE</Text> };
});
const { obtenerPracticasDelPaciente } = jest.requireMock('../src/services/panelFamiliaService');
const { enviarPractica } = jest.requireMock('../src/services/tareasService');

const modulo = (titulo: string) => ({
  id: `m-${titulo}`,
  titulo,
  objetivo: `Objetivo de ${titulo}`,
  video_guia_url: null,
  ideas_materiales: ['Espejo', 'Peluche'],
});
const FEEDBACK_ENVIADO = {
  audio_url: 'feedback.m4a',
  enviado_en: '2026-11-03T10:00:00Z',
  fecha_evaluacion: '2026-11-03T10:00:00Z',
  insignia: null,
  transcripcion: 'Muy bien',
  resumen_estructurado: null,
  resumen_aprobado: true,
  resumen_escrito: null,
};

const PENDIENTE: PracticaFamilia = {
  id: 'pend',
  estado: 'pendientes',
  fecha_asignacion: '2026-11-05T10:00:00Z',
  fecha_envio: null,
  instrucciones: 'Imitar dos gestos frente al espejo',
  modulos: modulo('Manos a la Obra'),
  feedback: null,
};
const ENVIADA: PracticaFamilia = {
  id: 'env',
  estado: 'completada',
  fecha_asignacion: '2026-10-15T10:00:00Z',
  fecha_envio: '2026-10-16T10:00:00Z',
  modulos: modulo('El Espejo'),
  feedback: null,
};
const CON_FEEDBACK: PracticaFamilia = {
  id: 'fb',
  estado: 'evaluada',
  fecha_asignacion: '2026-10-01T10:00:00Z',
  fecha_envio: '2026-10-02T10:00:00Z',
  modulos: modulo('Intención Comunicativa'),
  feedback: FEEDBACK_ENVIADO,
};
const PRACTICAS = [PENDIENTE, ENVIADA, CON_FEEDBACK];

const abrirLista = async (practicas: PracticaFamilia[] = PRACTICAS) => {
  obtenerPracticasDelPaciente.mockResolvedValue(practicas);
  await render(<InicioFamilia />);
  await screen.findByTestId('lista-mis-tareas');
};

describe('UT 1764 · Pantalla de una práctica', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParametros = {};
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('PA-1: una práctica «Pendiente» se abre con sus pestañas, el material y «Enviar evidencia» desactivado', async () => {
    await abrirLista();

    await fireEvent.press(screen.getByText('Pendiente'));

    // La pantalla de la práctica sustituye a la lista, con «Tarea» como pestaña abierta
    expect(screen.getByTestId('detalle-practica')).toBeOnTheScreen();
    expect(screen.queryByTestId('lista-mis-tareas')).toBeNull();
    expect(screen.getByTestId('pestana-practica-tarea').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('pestana-practica-feedback').props.accessibilityState.selected).toBe(false);

    // Material: objetivo, ideas de materiales y las instrucciones de la terapeuta con su botón de escuchar
    expect(screen.getByText('Objetivo de Manos a la Obra')).toBeOnTheScreen();
    expect(screen.getByText('Espejo, Peluche')).toBeOnTheScreen();
    expect(screen.getByText('Imitar dos gestos frente al espejo')).toBeOnTheScreen();
    expect(screen.getByText('Escuchar instrucciones')).toBeOnTheScreen();

    // Tarea: adjuntar o grabar el vídeo y enviar (sin vídeo, todavía no se puede)
    expect(screen.getByText('Adjuntar archivo')).toBeOnTheScreen();
    expect(screen.getByText('Grabar vídeo')).toBeOnTheScreen();
    expect(screen.getByTestId('boton-enviar-evidencia')).toBeDisabled();
  });

  it('PA-2: al enviar el vídeo se sigue en la misma práctica, que pasa a «Enviada» sin los botones de enviar', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///videos/prueba.mp4', name: 'prueba.mp4' }],
    });
    enviarPractica.mockResolvedValue({ id: 'pend', estado: 'completada' });
    obtenerPracticasDelPaciente
      .mockReset()
      .mockResolvedValueOnce(PRACTICAS)
      .mockResolvedValue([{ ...PENDIENTE, estado: 'completada', fecha_envio: '2026-11-06T10:00:00Z' }, ENVIADA, CON_FEEDBACK]);
    await render(<InicioFamilia />);
    await screen.findByTestId('lista-mis-tareas');

    await fireEvent.press(screen.getByText('Pendiente'));
    await fireEvent.press(screen.getByText('Adjuntar archivo'));
    expect(await screen.findByText('prueba.mp4')).toBeOnTheScreen();
    expect(screen.getByTestId('boton-enviar-evidencia')).toBeEnabled();
    // Lo que la familia le cuenta a la terapeuta (opcional) viaja con el vídeo
    await fireEvent.changeText(screen.getByTestId('comentario-familia'), 'Hoy le ha costado al principio');

    await fireEvent.press(screen.getByText('Enviar evidencia'));

    await waitFor(() =>
      expect(enviarPractica).toHaveBeenCalledWith('pend', 'file:///videos/prueba.mp4', 'Hoy le ha costado al principio'),
    );
    expect(await screen.findByText(/Práctica enviada/)).toBeOnTheScreen();
    expect(screen.getByTestId('detalle-practica')).toBeOnTheScreen();
    expect(screen.queryByText('Enviar evidencia')).toBeNull();
    expect(screen.queryByText('Adjuntar archivo')).toBeNull();
    expect(screen.queryByText('Grabar vídeo')).toBeNull();
  });

  it('PA-3: con feedback nuevo, «Feedback» lleva un indicador que se quita al abrir la pestaña', async () => {
    await abrirLista();

    await fireEvent.press(screen.getByTestId('pestana-tareas-feedback'));
    await fireEvent.press(screen.getByText('Con feedback'));

    // Se abre en «Tarea»: el feedback no se ve, pero se avisa de que hay uno nuevo
    expect(screen.getByTestId('pestana-practica-tarea').props.accessibilityState.selected).toBe(true);
    expect(screen.queryByText('FEEDBACK VISIBLE')).toBeNull();
    expect(screen.getByTestId('indicador-feedback-nuevo')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('pestana-practica-feedback'));
    expect(screen.getByText('FEEDBACK VISIBLE')).toBeOnTheScreen();
    expect(screen.queryByTestId('indicador-feedback-nuevo')).toBeNull();

    // Al volver a «Tarea» el indicador no reaparece
    await fireEvent.press(screen.getByTestId('pestana-practica-tarea'));
    expect(screen.queryByText('FEEDBACK VISIBLE')).toBeNull();
    expect(screen.queryByTestId('indicador-feedback-nuevo')).toBeNull();
  });

  it('PA-4: una práctica «Enviada» no muestra feedback (ni su borrador) ni el indicador', async () => {
    const conBorrador = {
      ...ENVIADA,
      feedback: { ...FEEDBACK_ENVIADO, enviado_en: null, resumen_aprobado: false, transcripcion: 'Borrador sin enviar' },
    };
    await abrirLista([PENDIENTE, conBorrador, CON_FEEDBACK]);

    await fireEvent.press(screen.getByTestId('pestana-tareas-enviadas'));
    await fireEvent.press(screen.getByText('Enviada'));
    await fireEvent.press(screen.getByTestId('pestana-practica-feedback'));

    expect(screen.queryByText('FEEDBACK VISIBLE')).toBeNull();
    expect(screen.queryByTestId('indicador-feedback-nuevo')).toBeNull();
    expect(screen.getByText('Todavía no hay feedback')).toBeOnTheScreen();
  });

  it('cada estado se ve diferenciado en la tarjeta del material', async () => {
    await abrirLista();

    for (const [estado, pestana] of [
      ['Pendiente', 'pendientes'],
      ['Enviada', 'enviadas'],
      ['Con feedback', 'feedback'],
    ]) {
      await fireEvent.press(screen.getByTestId(`pestana-tareas-${pestana}`));
      await fireEvent.press(screen.getByText(estado));
      expect(screen.getByTestId('estado-practica')).toHaveTextContent(estado);
      await fireEvent.press(screen.getByTestId('volver-a-mis-tareas'));
    }
  });

  it('con una práctica abierta, pulsar «Mis tareas» en la barra vuelve a la lista', async () => {
    await abrirLista();
    await fireEvent.press(screen.getByText('Pendiente'));
    expect(screen.getByTestId('detalle-practica')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('pestana-familia-tareas'));

    expect(await screen.findByTestId('lista-mis-tareas')).toBeOnTheScreen();
    expect(screen.queryByTestId('detalle-practica')).toBeNull();
  });

  it('«← Mis tareas» vuelve a la lista de prácticas', async () => {
    await abrirLista();
    await fireEvent.press(screen.getByText('Pendiente'));
    expect(screen.getByTestId('detalle-practica')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('volver-a-mis-tareas'));

    expect(await screen.findByTestId('lista-mis-tareas')).toBeOnTheScreen();
    expect(screen.queryByTestId('detalle-practica')).toBeNull();
  });

  it('si se llega desde «Inicio» con una tarea, se abre directamente su pantalla', async () => {
    mockParametros = { tareaId: 'pend' };
    obtenerPracticasDelPaciente.mockResolvedValue(PRACTICAS);

    await render(<InicioFamilia />);

    expect(await screen.findByTestId('detalle-practica')).toBeOnTheScreen();
    expect(screen.getByText('Objetivo de Manos a la Obra')).toBeOnTheScreen();
  });
});
