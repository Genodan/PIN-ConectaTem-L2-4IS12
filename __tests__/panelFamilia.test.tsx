import { fireEvent, render, screen, within } from '@testing-library/react-native';

import InicioFamilia from '../src/app/familia/tareas';

// Prueba de aceptación de la UT 1141 "Panel principal de la familia" (Worki).
// La base de datos se simula: no se tocan datos reales de Supabase.
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, didJustFinish: false, currentTime: 0, duration: 0 }),
}));

jest.mock('../src/services/tareasService', () => ({
  obtenerTodosLosPacientes: jest.fn(async () => [
    { id: 'hugo', nombre_nino: 'Hugo', nombre_familia: 'Marta Sanchis' },
  ]),
  enviarPractica: jest.fn(),
}));

// Condición: Hugo tiene dos prácticas en «Intención Comunicativa» y una en «El Espejo»,
// una de ellas con feedback nuevo
const modulo = (id: string, titulo: string) => ({ id, titulo, objetivo: 'Objetivo', video_guia_url: null, ideas_materiales: null });
jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: jest.fn(async () => [
    {
      id: 'espejo-1',
      estado: 'evaluada',
      fecha_asignacion: '2026-10-22T10:00:00Z',
      fecha_envio: '2026-10-23T10:00:00Z',
      modulos: modulo('mod-3', 'El Espejo'),
      feedback: {
        audio_url: null,
        enviado_en: '2026-10-25T10:00:00Z',
        fecha_evaluacion: null,
        insignia: null,
        transcripcion: 'Muy bien, Marta. Hugo ha imitado los dos gestos.',
        resumen_estructurado: null,
        // Feedback ya revisado y enviado por la terapeuta (UT 1353)
        resumen_aprobado: false,
        resumen_escrito: 'Hugo imita bien; seguid con un gesto nuevo cada día.',
      },
    },
    {
      id: 'intencion-2',
      estado: 'pendientes',
      fecha_asignacion: '2026-10-21T10:00:00Z',
      fecha_envio: null,
      modulos: modulo('mod-1', 'Intención Comunicativa'),
      feedback: null,
    },
    {
      id: 'intencion-1',
      estado: 'completada',
      fecha_asignacion: '2026-10-15T10:00:00Z',
      fecha_envio: '2026-10-18T10:00:00Z',
      modulos: modulo('mod-1', 'Intención Comunicativa'),
      feedback: null,
    },
  ]),
}));

// Reproductor y comentario de «Ver feedback» (UT 1352) simplificados: aquí solo importa dónde aparecen
jest.mock('../src/components/VerFeedback', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    NotaDeVoz: () => <Text>Nota de voz</Text>,
    ComentarioEscrito: ({ feedback }: { feedback: { transcripcion: string | null } }) => (
      <Text>{feedback.transcripcion}</Text>
    ),
    textoInsignia: (insignia: string) => insignia,
  };
});

jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

describe('UT 1141 · Panel principal de la familia', () => {
  it('Marta ve las prácticas de Hugo separadas por estado en pestañas, y la del feedback nuevo marcada', async () => {
    // Pasos: Marta entra en «Mis tareas» con «Hugo (Marta Sanchis)»
    await render(<InicioFamilia />);
    expect(await screen.findByTestId('lista-mis-tareas')).toBeOnTheScreen();

    // Una pestaña por estado, con cuántas prácticas hay en cada una
    expect(screen.getByText('Pendientes · 1')).toBeOnTheScreen();
    expect(screen.getByText('Enviadas · 1')).toBeOnTheScreen();
    expect(screen.getByText('Con feedback · 1')).toBeOnTheScreen();

    // Cada pestaña muestra sus prácticas con su estado
    expect(screen.getByText('Pendiente')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('pestana-tareas-enviadas'));
    expect(screen.getByText('Enviada')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('pestana-tareas-feedback'));
    expect(screen.getByText('Con feedback')).toBeOnTheScreen();

    // La del feedback nuevo aparece marcada, y su pestaña lleva el punto de novedad
    expect(screen.getAllByText('Feedback nuevo')).toHaveLength(1);
    expect(screen.getByTestId('novedades-pestana-feedback')).toBeOnTheScreen();

    // Arriba, en pequeño, el último feedback con lo que ha escrito la terapeuta
    const ultimo = screen.getByTestId('tarjeta-feedback-reciente');
    expect(within(ultimo).getByText('El Espejo')).toBeOnTheScreen();
    expect(within(ultimo).getByText('«Hugo imita bien; seguid con un gesto nuevo cada día.»')).toBeOnTheScreen();
  });

  it('la tarjeta del último feedback abre su práctica directamente en la pestaña «Feedback»', async () => {
    await render(<InicioFamilia />);
    await screen.findByTestId('lista-mis-tareas');

    await fireEvent.press(screen.getByTestId('tarjeta-feedback-reciente'));

    expect(screen.getByTestId('detalle-practica')).toBeOnTheScreen();
    expect(screen.getByTestId('pestana-practica-feedback').props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('Muy bien, Marta. Hugo ha imitado los dos gestos.')).toBeOnTheScreen();
  });

  it('al abrir una práctica con feedback, el feedback aparece en su pestaña «Feedback»', async () => {
    await render(<InicioFamilia />);
    await screen.findByTestId('lista-mis-tareas');

    // El primer «El Espejo» es el del último feedback; el segundo, la práctica en la pestaña «Con feedback»
    await fireEvent.press(screen.getByTestId('pestana-tareas-feedback'));
    const practicaEspejo = screen.getAllByText('El Espejo')[1];
    await fireEvent.press(practicaEspejo);

    // Con la práctica abierta se ve ella sola; el feedback está en la pestaña «Feedback»
    expect(screen.queryByText('Muy bien, Marta. Hugo ha imitado los dos gestos.')).toBeNull();
    await fireEvent.press(screen.getByTestId('pestana-practica-feedback'));
    expect(screen.getByText('Muy bien, Marta. Hugo ha imitado los dos gestos.')).toBeOnTheScreen();
  });
});
