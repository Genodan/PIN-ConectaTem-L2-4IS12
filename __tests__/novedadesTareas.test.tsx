import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import MisTareasFamilia from '../src/app/familia/tareas';
import { RevisionTareas } from '../src/components/RevisionTareas';
import { PracticaFamilia } from '../src/services/panelFamiliaService';

// UT 1139 · Novedades de tareas y feedbacks. La base de datos y el tiempo real se simulan: no se tocan datos reales.
jest.setTimeout(30000);

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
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
  obtenerTareasCompletadas: jest.fn(),
  obtenerUrlVideo: jest.fn(async () => 'https://storage.test/firmada'),
}));
jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: jest.fn(),
}));
jest.mock('../src/services/novedadesService', () => ({
  marcarPracticaVistaPorLaFamilia: jest.fn(),
  marcarEntregaVistaPorLaTerapeuta: jest.fn(),
  suscribirseANovedades: jest.fn(() => () => undefined),
}));
jest.mock('../src/components/FeedbackDePractica', () => {
  const { Text } = jest.requireActual('react-native');
  return { FeedbackDePractica: () => <Text>FEEDBACK VISIBLE</Text> };
});
jest.mock('../src/components/DarFeedback', () => ({ DarFeedback: () => null }));

const { obtenerPracticasDelPaciente } = jest.requireMock('../src/services/panelFamiliaService');
const { obtenerTareasCompletadas } = jest.requireMock('../src/services/tareasService');
const { marcarPracticaVistaPorLaFamilia, marcarEntregaVistaPorLaTerapeuta } = jest.requireMock(
  '../src/services/novedadesService',
);

const VISTO = '2026-11-20T10:00:00Z';
const modulo = (titulo: string, id = `m-${titulo}`) => ({
  id,
  titulo,
  objetivo: `Objetivo de ${titulo}`,
  video_guia_url: null,
  ideas_materiales: ['Espejo'],
});
const feedbackEnviadoEl = (enviado_en: string) => ({
  audio_url: 'feedback.m4a',
  enviado_en,
  fecha_evaluacion: enviado_en,
  insignia: null,
  transcripcion: 'Muy bien',
  resumen_estructurado: null,
  resumen_aprobado: true,
  resumen_escrito: null,
});

const tareaNueva = (extra: Partial<PracticaFamilia> = {}): PracticaFamilia => ({
  id: 'nueva',
  estado: 'pendientes',
  fecha_asignacion: '2026-11-25T10:00:00Z',
  fecha_envio: null,
  visto_por_familia_en: null,
  modulos: modulo('Manos a la Obra'),
  feedback: null,
  ...extra,
});
const tareaVista = (extra: Partial<PracticaFamilia> = {}): PracticaFamilia =>
  tareaNueva({ id: 'vista', visto_por_familia_en: VISTO, modulos: modulo('El Espejo'), ...extra });
const conFeedbackNuevo = (extra: Partial<PracticaFamilia> = {}): PracticaFamilia => ({
  id: 'fb-nuevo',
  estado: 'evaluada',
  fecha_asignacion: '2026-11-01T10:00:00Z',
  fecha_envio: '2026-11-02T10:00:00Z',
  visto_por_familia_en: '2026-11-10T10:00:00Z',
  modulos: modulo('Intención Comunicativa'),
  feedback: feedbackEnviadoEl('2026-11-15T10:00:00Z'),
  ...extra,
});

const abrirLista = async (practicas: PracticaFamilia[], pestana?: 'enviadas' | 'feedback') => {
  obtenerPracticasDelPaciente.mockResolvedValue(practicas);
  await render(<MisTareasFamilia />);
  await screen.findByTestId('lista-mis-tareas');
  // Las prácticas con feedback están en su propia pestaña
  if (pestana) await fireEvent.press(screen.getByTestId(`pestana-tareas-${pestana}`));
};
const tarjetaDe = (titulo: string) => screen.getAllByTestId('tarjeta-practica').find((t) => within(t).queryByText(titulo))!;

beforeEach(() => {
  jest.clearAllMocks();
  marcarPracticaVistaPorLaFamilia.mockResolvedValue(VISTO);
  marcarEntregaVistaPorLaTerapeuta.mockResolvedValue(VISTO);
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('UT 1139 · Familia: tareas nuevas en «Mis tareas»', () => {
  it('una tarea que la familia no ha abierto aparece señalada como nueva; las ya vistas, sin señal', async () => {
    await abrirLista([tareaNueva(), tareaVista()]);

    expect(within(tarjetaDe('Manos a la Obra')).getByText('Tarea nueva')).toBeOnTheScreen();
    expect(within(tarjetaDe('El Espejo')).queryByText('Tarea nueva')).toBeNull();
    expect(screen.getAllByText('Tarea nueva')).toHaveLength(1);
  });

  it('al abrir la tarea se guarda como vista y, al volver a la lista, ya no está señalada', async () => {
    await abrirLista([tareaNueva(), tareaVista()]);

    await fireEvent.press(screen.getByText('Manos a la Obra'));

    expect(await screen.findByTestId('detalle-practica')).toBeOnTheScreen();
    await waitFor(() => expect(marcarPracticaVistaPorLaFamilia).toHaveBeenCalledWith('nueva'));

    await fireEvent.press(screen.getByTestId('volver-a-mis-tareas'));
    await screen.findByTestId('lista-mis-tareas');
    expect(screen.queryByText('Tarea nueva')).toBeNull();
  });

  it('abrir una tarea ya vista no guarda nada', async () => {
    await abrirLista([tareaVista()]);

    await fireEvent.press(screen.getByText('El Espejo'));

    expect(await screen.findByTestId('detalle-practica')).toBeOnTheScreen();
    expect(marcarPracticaVistaPorLaFamilia).not.toHaveBeenCalled();
  });

  it('si no se puede guardar el «visto», la práctica se abre igual y sigue señalada como nueva', async () => {
    marcarPracticaVistaPorLaFamilia.mockRejectedValue(new Error('sin conexión'));
    await abrirLista([tareaNueva()]);

    await fireEvent.press(screen.getByText('Manos a la Obra'));
    expect(await screen.findByTestId('detalle-practica')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('volver-a-mis-tareas'));
    await screen.findByTestId('lista-mis-tareas');
    expect(screen.getByText('Tarea nueva')).toBeOnTheScreen();
  });
});

describe('UT 1139 · Familia: feedback nuevo', () => {
  it('un feedback enviado después de la última apertura está señalado; uno ya visto, no', async () => {
    const yaVisto = conFeedbackNuevo({
      id: 'fb-visto',
      modulos: modulo('El Espejo'),
      visto_por_familia_en: '2026-11-18T10:00:00Z', // posterior al feedback
    });
    await abrirLista([conFeedbackNuevo(), yaVisto], 'feedback');

    expect(within(tarjetaDe('Intención Comunicativa')).getByText('Feedback nuevo')).toBeOnTheScreen();
    expect(within(tarjetaDe('El Espejo')).queryByText('Feedback nuevo')).toBeNull();
  });

  it('al abrirlo se guarda como visto, pero su pestaña «Feedback» lleva el punto mientras está abierto', async () => {
    await abrirLista([conFeedbackNuevo()], 'feedback');

    await fireEvent.press(within(tarjetaDe('Intención Comunicativa')).getByText('Intención Comunicativa'));

    await waitFor(() => expect(marcarPracticaVistaPorLaFamilia).toHaveBeenCalledWith('fb-nuevo'));
    expect(screen.getByTestId('indicador-feedback-nuevo')).toBeOnTheScreen();

    // La familia lo lee: el punto de la pestaña desaparece
    await fireEvent.press(screen.getByTestId('pestana-practica-feedback'));
    expect(screen.queryByTestId('indicador-feedback-nuevo')).toBeNull();
  });

  it('al volver a abrir la práctica más tarde ya no hay feedback nuevo, ni en la lista ni en la pestaña', async () => {
    await abrirLista([conFeedbackNuevo()], 'feedback');
    await fireEvent.press(within(tarjetaDe('Intención Comunicativa')).getByText('Intención Comunicativa'));
    await waitFor(() => expect(marcarPracticaVistaPorLaFamilia).toHaveBeenCalled());

    await fireEvent.press(screen.getByTestId('volver-a-mis-tareas'));
    await screen.findByTestId('lista-mis-tareas');
    expect(screen.queryByText('Feedback nuevo')).toBeNull();

    await fireEvent.press(within(tarjetaDe('Intención Comunicativa')).getByText('Intención Comunicativa'));
    await screen.findByTestId('detalle-practica');
    expect(screen.queryByTestId('indicador-feedback-nuevo')).toBeNull();
    expect(marcarPracticaVistaPorLaFamilia).toHaveBeenCalledTimes(1);
  });

  it('un borrador de feedback (práctica «Enviada») no genera ninguna señal', async () => {
    const borrador: PracticaFamilia = {
      id: 'borrador',
      estado: 'completada',
      fecha_asignacion: '2026-11-01T10:00:00Z',
      fecha_envio: '2026-11-02T10:00:00Z',
      visto_por_familia_en: VISTO,
      modulos: modulo('El Espejo'),
      feedback: { ...feedbackEnviadoEl('2026-11-25T10:00:00Z'), enviado_en: null },
    };
    await abrirLista([borrador]);

    expect(screen.queryByText('Feedback nuevo')).toBeNull();
    expect(screen.queryByText('Tarea nueva')).toBeNull();
  });
});

describe('UT 1139 · Familia: novedades en las pestañas', () => {
  it('la pestaña con tareas nuevas lleva un punto de novedad; las que no tienen novedades, no', async () => {
    const mismoModulo = modulo('Manos a la Obra', 'm-comun');
    await abrirLista([
      tareaNueva({ id: 'a', modulos: mismoModulo }),
      tareaNueva({ id: 'b', modulos: mismoModulo, fecha_asignacion: '2026-11-24T10:00:00Z' }),
      tareaVista({ id: 'c', modulos: modulo('El Espejo') }),
    ]);

    expect(screen.getByTestId('novedades-pestana-pendientes')).toBeOnTheScreen();
    expect(screen.queryByTestId('novedades-pestana-feedback')).toBeNull();
    expect(screen.getAllByText('Tarea nueva')).toHaveLength(2);
  });

  it('un feedback nuevo pone el punto en «Con feedback»', async () => {
    await abrirLista([conFeedbackNuevo(), tareaVista()]);
    expect(screen.getByTestId('novedades-pestana-feedback')).toBeOnTheScreen();
    expect(screen.queryByTestId('novedades-pestana-pendientes')).toBeNull();
  });

  it('sin novedades, ninguna pestaña lleva punto', async () => {
    await abrirLista([tareaVista()]);
    expect(screen.queryByTestId('novedades-pestana-pendientes')).toBeNull();
    expect(screen.queryByTestId('novedades-pestana-feedback')).toBeNull();
  });
});

describe('UT 1139 · Terapeuta: entregas nuevas en la bandeja', () => {
  const entrega = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    estado: 'completada',
    video_url: `tarea_${id}.webm`,
    fecha_envio: '2026-11-25T10:00:00Z',
    visto_por_terapeuta_en: null,
    pacientes: { nombre_nino: `Niño ${id}`, nombre_familia: `Familia ${id}` },
    modulos: { titulo: 'El Espejo' },
    ...extra,
  });
  let abrirUrl: jest.SpyInstance;

  beforeEach(() => {
    abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  it('cada entrega sin abrir aparece resaltada y las ya abiertas, sin señal', async () => {
    obtenerTareasCompletadas.mockResolvedValue([entrega('uno'), entrega('dos', { visto_por_terapeuta_en: VISTO })]);

    await render(<RevisionTareas terapeutaIdActual="terap-1" />);
    const entregas = await screen.findAllByTestId('entrega-practica');

    expect(within(entregas[0]).getByTestId('entrega-nueva')).toBeOnTheScreen();
    expect(within(entregas[1]).queryByTestId('entrega-nueva')).toBeNull();
  });

  it('al abrir el vídeo de una entrega se guarda como vista y deja de estar resaltada', async () => {
    obtenerTareasCompletadas.mockResolvedValue([entrega('uno')]);
    await render(<RevisionTareas terapeutaIdActual="terap-1" />);

    await fireEvent.press(await screen.findByText('▶️ Ver vídeo de la práctica'));

    await waitFor(() => expect(marcarEntregaVistaPorLaTerapeuta).toHaveBeenCalledWith('uno'));
    expect(abrirUrl).toHaveBeenCalledWith('https://storage.test/firmada');
    await waitFor(() => expect(screen.queryByTestId('entrega-nueva')).toBeNull());
  });

  it('si el vídeo no se puede abrir, la entrega sigue siendo nueva', async () => {
    const { obtenerUrlVideo } = jest.requireMock('../src/services/tareasService');
    obtenerUrlVideo.mockRejectedValueOnce(new Error('No se pudo cargar el vídeo'));
    obtenerTareasCompletadas.mockResolvedValue([entrega('uno')]);
    await render(<RevisionTareas terapeutaIdActual="terap-1" />);

    await fireEvent.press(await screen.findByText('▶️ Ver vídeo de la práctica'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(marcarEntregaVistaPorLaTerapeuta).not.toHaveBeenCalled();
    expect(screen.getByTestId('entrega-nueva')).toBeOnTheScreen();
  });

  it('una práctica enviada con la bandeja abierta aparece sin recargar la pantalla', async () => {
    const { suscribirseANovedades } = jest.requireMock('../src/services/novedadesService');
    obtenerTareasCompletadas.mockResolvedValue([]);
    await render(<RevisionTareas terapeutaIdActual="terap-1" />);
    await screen.findByText('No tienes tareas pendientes de revisar.');
    expect(suscribirseANovedades).toHaveBeenCalledWith('terapeuta_id', 'terap-1', expect.any(Function));

    // Llega una entrega (aviso de tiempo real)
    obtenerTareasCompletadas.mockResolvedValue([entrega('uno')]);
    await act(async () => suscribirseANovedades.mock.calls[0][2]());

    expect(await screen.findByTestId('entrega-nueva')).toBeOnTheScreen();
  });
});
