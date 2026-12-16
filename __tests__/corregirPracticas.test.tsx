import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import EvidenciasTerapeuta from '../src/app/terapeuta/evidencias';
import type { Evidencia } from '../src/services/evidenciasService';

// Nueva interfaz · «Corregir prácticas» (Figma «CORREGIR PRÁCTICAS - TERAPEUTA»), pestaña «Evidencias».
// Base de datos, IA y micrófono simulados: no se tocan datos reales ni se graba voz. Datos inventados.
jest.setTimeout(30000);

let mockParametros: { tarea?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParametros,
}));

const mockAlCambiarDatos = jest.fn();
jest.mock('../src/sesion/SesionTerapeuta', () => ({
  useSesionTerapeuta: () => ({
    terapeutas: [{ id: 'terapeuta-1', nombre: 'Terapeuta Uno' }],
    terapeutaActual: 'terapeuta-1',
    nombreActual: 'Terapeuta Uno',
    cargando: false,
    elegirTerapeuta: jest.fn(),
    datosVersion: 0,
    alCambiarDatos: mockAlCambiarDatos,
  }),
}));

// Micrófono simulado
const mockGrabadora = {
  uri: null as string | null,
  prepareToRecordAsync: jest.fn(async () => undefined),
  record: jest.fn(),
  stop: jest.fn(async () => {
    mockGrabadora.uri = 'file:///cache/nota.m4a';
  }),
};
let mockGrabando = false;
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioRecorder: () => mockGrabadora,
  useAudioRecorderState: () => ({ isRecording: mockGrabando, durationMillis: 12000 }),
}));

let mockBandeja: Evidencia[] = [];
jest.mock('../src/services/evidenciasService', () => ({
  ...jest.requireActual('../src/services/evidenciasService'),
  obtenerBandejaEvidencias: jest.fn(async () => mockBandeja),
}));

const mockMarcarVista = jest.fn(async (_id: string) => '2026-12-07T10:00:00Z');
jest.mock('../src/services/novedadesService', () => ({
  marcarEntregaVistaPorLaTerapeuta: (id: string) => mockMarcarVista(id),
  suscribirseANovedades: () => () => undefined,
}));

jest.mock('../src/services/tareasService', () => ({
  obtenerUrlVideo: jest.fn(async () => 'https://storage/video-firmado.mp4'),
}));

const RESUMEN_IA = {
  punto_fuerte: 'Ha esperado su turno.',
  a_mejorar: 'Le cuesta mirar a la cara.',
  foco_semana: 'Dos minutos de juego frente al espejo.',
};
jest.mock('../src/services/feedbackService', () => ({
  crearFeedbackInicial: jest.fn(async () => 'feedback-nuevo'),
  procesarAudioConIA: jest.fn(async () => ({
    transcripcion: 'Muy bien. Ha esperado su turno y le cuesta mirar a la cara.',
    resumen_estructurado: {
      punto_fuerte: 'Ha esperado su turno.',
      a_mejorar: 'Le cuesta mirar a la cara.',
      foco_semana: 'Dos minutos de juego frente al espejo.',
    },
  })),
  actualizarFeedbackFinal: jest.fn(async () => undefined),
}));
jest.mock('../src/services/darFeedbackService', () => ({ enviarFeedback: jest.fn(async () => ({})) }));

const { crearFeedbackInicial, procesarAudioConIA, actualizarFeedbackFinal } = jest.requireMock('../src/services/feedbackService');
const { enviarFeedback } = jest.requireMock('../src/services/darFeedbackService');

const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000).toISOString();
const evidencia = (extra: Partial<Evidencia>): Evidencia => ({
  id: 'e',
  estado: 'por-revisar',
  pacienteId: 'p1',
  nino: 'Niño 1',
  identificador: '59321538',
  modulo: 'El Espejo',
  titulo: 'El Espejo',
  numero: 1,
  instrucciones: 'Imitar dos gestos frente al espejo',
  comentarioFamilia: null,
  videoUrl: 'tarea_e.mp4',
  fechaEnvio: hace(5),
  nueva: false,
  feedback: null,
  ...extra,
});

const BANDEJA = (): Evidencia[] => [
  evidencia({
    id: 'e1',
    titulo: 'Imito gestos',
    numero: 3,
    nueva: true,
    comentarioFamilia: 'Al principio le ha costado, luego se ha reído mucho.',
  }),
  evidencia({ id: 'e2', nino: 'Niño 2', identificador: '76366061', modulo: 'El Reloj de la Calma', titulo: 'El Reloj de la Calma', fechaEnvio: hace(60) }),
  evidencia({
    id: 'e3',
    estado: 'revisada',
    nino: 'Niño 3',
    titulo: 'Manos a la Obra',
    modulo: 'Manos a la Obra',
    feedback: {
      id: 'f3',
      audioUrl: 'f3.m4a',
      transcripcion: 'Ha amasado muy bien la plastilina.',
      resumen: { punto_fuerte: 'Amasa con las dos manos.', a_mejorar: '', foco_semana: 'Hacer churros.' },
      resumenAprobado: true,
      resumenEscrito: null,
      enviadoEn: hace(120),
    },
  }),
];

const abrir = async () => {
  const utils = await render(<EvidenciasTerapeuta />);
  await screen.findByTestId('revision-evidencia');
  return utils;
};
const panel = () => within(screen.getByTestId('revision-evidencia'));

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = {};
  mockBandeja = BANDEJA();
  mockGrabadora.uri = null;
  mockGrabando = false;
});

describe('Corregir prácticas · bandeja', () => {
  it('PA-1: la bandeja muestra las prácticas por revisar y abre la primera con lo que cuenta la familia', async () => {
    await abrir();

    expect(screen.getByText('Bandeja de evidencias')).toBeOnTheScreen();
    expect(screen.getByText('Por revisar · 2')).toBeOnTheScreen();
    expect(screen.getByText('Revisadas · 1')).toBeOnTheScreen();

    const tarjetas = screen.getAllByTestId('tarjeta-evidencia-bandeja');
    expect(tarjetas).toHaveLength(2);
    expect(within(tarjetas[0]).getByText('El Espejo · Niño 1')).toBeOnTheScreen();
    expect(within(tarjetas[0]).getByText('Tarea #3 · Imito gestos')).toBeOnTheScreen();
    expect(within(tarjetas[0]).getByText(/^Hoy, \d\d:\d\d · «Imitar dos gestos frente al espejo»$/)).toBeOnTheScreen();
    // Sin título propio, la tarjeta lleva el nombre del módulo
    expect(within(tarjetas[1]).getByText('Tarea #1 · El Reloj de la Calma')).toBeOnTheScreen();

    // Panel de la primera: título, paciente y tarea, vídeo y lo que cuenta la familia
    expect(panel().getByText('Imito gestos')).toBeOnTheScreen();
    expect(panel().getByText(/Paciente #59321538 · Tarea #3 · Enviada por la familia hoy, \d\d:\d\d/)).toBeOnTheScreen();
    expect(await screen.findByTestId('video-mock')).toBeOnTheScreen();
    expect(panel().getByText('Al principio le ha costado, luego se ha reído mucho.')).toBeOnTheScreen();

    // Abrir una entrega nueva la marca como vista (UT 1139)
    await waitFor(() => expect(mockMarcarVista).toHaveBeenCalledWith('e1'));
  });

  it('PA-2: si la familia no ha escrito nada, se indica; y se puede buscar por identificador', async () => {
    await abrir();
    await fireEvent.press(screen.getAllByTestId('tarjeta-evidencia-bandeja')[1]);
    expect(panel().getByText('La familia no ha escrito nada esta vez.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Buscar por nombre o identificador'), '#7636');
    expect(screen.getAllByTestId('tarjeta-evidencia-bandeja')).toHaveLength(1);
    expect(screen.getByText('El Reloj de la Calma · Niño 2')).toBeOnTheScreen();
  });

  it('PA-3: «Overview» muestra las instrucciones y el módulo; «Comentarios» de momento no se puede abrir', async () => {
    await abrir();
    await fireEvent.press(screen.getByTestId('pestana-revision-overview'));
    expect(panel().getByText('Descripción e instrucciones')).toBeOnTheScreen();
    expect(panel().getByText('Imitar dos gestos frente al espejo')).toBeOnTheScreen();
    expect(screen.getByTestId('pestana-revision-comentarios')).toBeDisabled();
  });

  it('PA-4: si se llega desde el inicio con una práctica, se abre esa', async () => {
    mockParametros = { tarea: 'e2' };
    await abrir();
    await waitFor(() => expect(panel().getByText(/Paciente #76366061/)).toBeOnTheScreen());
  });
});

describe('Corregir prácticas · dar feedback', () => {
  it('PA-5: la terapeuta escribe el feedback, lo envía y la práctica pasa a «Revisadas»', async () => {
    await abrir();
    await fireEvent.changeText(screen.getByTestId('texto-feedback'), '  Muy buen trabajo con los gestos.  ');
    await fireEvent.press(screen.getByText('Enviar feedback y marcar revisada'));

    await waitFor(() => expect(enviarFeedback).toHaveBeenCalledWith('e1', { texto: 'Muy buen trabajo con los gestos.' }));
    expect(actualizarFeedbackFinal).not.toHaveBeenCalled();
    expect(await screen.findByTestId('aviso-feedback-enviado')).toHaveTextContent(/Niño 1.*«Revisadas»/);
    expect(mockAlCambiarDatos).toHaveBeenCalled();
    // Se pasa a la siguiente por revisar
    expect(panel().getByText(/Paciente #76366061/)).toBeOnTheScreen();
  });

  it('PA-6: con el feedback vacío el botón de enviar está desactivado y no se envía nada', async () => {
    await abrir();
    const boton = screen.getByTestId('boton-enviar-feedback');
    expect(boton).toBeDisabled();
    await fireEvent.press(boton);
    expect(enviarFeedback).not.toHaveBeenCalled();

    // Solo espacios: sigue desactivado
    await fireEvent.changeText(screen.getByTestId('texto-feedback'), '    ');
    expect(screen.getByTestId('boton-enviar-feedback')).toBeDisabled();

    // Al escribir algo se activa
    await fireEvent.changeText(screen.getByTestId('texto-feedback'), 'Muy bien');
    expect(screen.getByTestId('boton-enviar-feedback')).toBeEnabled();
  });

  const grabarYTranscribir = async (rerender: (ui: React.ReactElement) => Promise<void> | void) => {
    await fireEvent.press(screen.getByLabelText('Grabar nota de voz'));
    expect(mockGrabadora.record).toHaveBeenCalled();
    mockGrabando = true;
    await rerender(<EvidenciasTerapeuta />);
    expect(screen.getByTestId('grabando')).toHaveTextContent(/Grabando 0:12/);
    expect(screen.getByTestId('boton-enviar-feedback')).toBeDisabled();

    mockGrabando = false;
    await fireEvent.press(screen.getByLabelText('Parar la grabación y transcribir'));
    await waitFor(() => expect(procesarAudioConIA).toHaveBeenCalledWith('feedback-nuevo'));
    expect(crearFeedbackInicial).toHaveBeenCalledWith('e1', 'file:///cache/nota.m4a');
  };

  it('PA-7: graba una nota de voz, la IA la transcribe y resume; corrige el resumen, lo aprueba y lo envía', async () => {
    const { rerender } = await abrir();
    await grabarYTranscribir(rerender);

    // La transcripción va al campo de feedback y el asistente se abre con el resumen
    expect(screen.getByTestId('texto-feedback').props.value).toBe('Muy bien. Ha esperado su turno y le cuesta mirar a la cara.');
    expect(screen.getByTestId('cuerpo-asistente')).toBeOnTheScreen();
    expect(screen.getByTestId('resumen-punto_fuerte').props.value).toBe(RESUMEN_IA.punto_fuerte);

    await fireEvent.changeText(screen.getByTestId('resumen-a_mejorar'), 'Todavía no mira a la cara: espera a que lo haga.');
    await fireEvent.press(screen.getByLabelText('Aprobar el resumen'));
    expect(screen.getByTestId('estado-resumen')).toHaveTextContent(/Resumen aprobado/);

    await fireEvent.press(screen.getByText('Enviar feedback y marcar revisada'));
    await waitFor(() =>
      expect(actualizarFeedbackFinal).toHaveBeenCalledWith('feedback-nuevo', 'e1', {
        transcripcion: 'Muy bien. Ha esperado su turno y le cuesta mirar a la cara.',
        resumen_aprobado: true,
        resumen_estructurado: { ...RESUMEN_IA, a_mejorar: 'Todavía no mira a la cara: espera a que lo haga.' },
        resumen_escrito: null,
      }),
    );
    expect(enviarFeedback).not.toHaveBeenCalled();
  });

  it('PA-8: si descarta el resumen, la familia solo ve el texto de la terapeuta', async () => {
    const { rerender } = await abrir();
    await grabarYTranscribir(rerender);
    await fireEvent.changeText(screen.getByTestId('texto-feedback'), 'Texto revisado por la terapeuta.');
    await fireEvent.press(screen.getByLabelText('Descartar el resumen'));
    expect(screen.getByTestId('estado-resumen')).toHaveTextContent(/la familia solo verá tu texto/);

    await fireEvent.press(screen.getByText('Enviar feedback y marcar revisada'));
    await waitFor(() =>
      expect(actualizarFeedbackFinal).toHaveBeenCalledWith('feedback-nuevo', 'e1', {
        transcripcion: null,
        resumen_aprobado: false,
        resumen_estructurado: RESUMEN_IA,
        resumen_escrito: 'Texto revisado por la terapeuta.',
      }),
    );
  });

  it('PA-9: no se puede aprobar un resumen vacío', async () => {
    const { rerender } = await abrir();
    await grabarYTranscribir(rerender);
    for (const clave of ['punto_fuerte', 'a_mejorar', 'foco_semana']) {
      await fireEvent.changeText(screen.getByTestId(`resumen-${clave}`), ' ');
    }
    // Sin resumen ya no se muestran ✓ y ✕; enviar sin aprobar es válido
    expect(screen.queryByLabelText('Aprobar el resumen')).toBeNull();
  });

  it('PA-10: el asistente de IA se despliega y se pliega con la flecha', async () => {
    await abrir();
    expect(screen.queryByTestId('cuerpo-asistente')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Mostrar el asistente de IA'));
    expect(screen.getByTestId('cuerpo-asistente')).toHaveTextContent(/Graba tu feedback con el micrófono/);
    await fireEvent.press(screen.getByLabelText('Ocultar el asistente de IA'));
    expect(screen.queryByTestId('cuerpo-asistente')).toBeNull();
  });
});

describe('Corregir prácticas · revisadas', () => {
  it('PA-11: una práctica revisada se ve en solo lectura, con el feedback y el resumen enviados', async () => {
    await abrir();
    await fireEvent.press(screen.getByTestId('pestana-revisada'));

    expect(panel().getByText('Manos a la Obra')).toBeOnTheScreen();
    expect(panel().getAllByText('Revisada').length).toBeGreaterThan(0);
    expect(screen.getByTestId('feedback-enviado')).toHaveTextContent('Ha amasado muy bien la plastilina.');
    expect(panel().getByText(/con nota de voz/)).toBeOnTheScreen();
    expect(screen.queryByTestId('texto-feedback')).toBeNull();
    expect(screen.queryByText('Enviar feedback y marcar revisada')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Mostrar el asistente de IA'));
    expect(screen.getByText('Resumen aprobado: la familia lo ve junto a tu feedback.')).toBeOnTheScreen();
    expect(screen.getByText(/Amasa con las dos manos\./)).toBeOnTheScreen();
    expect(screen.queryByText('A mejorar')).toBeNull(); // apartado vacío
    expect(screen.queryByLabelText('Aprobar el resumen')).toBeNull();
  });
});
