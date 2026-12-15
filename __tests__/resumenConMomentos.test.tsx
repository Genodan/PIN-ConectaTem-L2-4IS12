import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FeedbackDePractica } from '../src/components/FeedbackDePractica';
import { RevisionEvidencia } from '../src/components/kairos/RevisionEvidencia';
import type { Evidencia } from '../src/services/evidenciasService';

// UT 1402 — Enlazar el resumen con la nota de voz. Reproductor, almacenamiento y base de datos simulados;
// datos inventados.

const mockReproductor = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async (_s: number) => undefined) };
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioRecorder: () => ({ uri: null, prepareToRecordAsync: jest.fn(), record: jest.fn(), stop: jest.fn() }),
  useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0 }),
  useAudioPlayer: () => mockReproductor,
  useAudioPlayerStatus: () => ({ playing: false, didJustFinish: false, currentTime: 0, duration: 90 }),
}));

jest.mock('../src/utils/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        createSignedUrl: jest.fn(async () => ({ data: { signedUrl: 'https://storage/nota.m4a' }, error: null })),
      }),
    },
  },
}));

jest.mock('../src/services/tareasService', () => ({ obtenerUrlVideo: jest.fn(async () => 'https://storage/video.mp4') }));
jest.mock('../src/services/feedbackService', () => ({
  crearFeedbackInicial: jest.fn(),
  procesarAudioConIA: jest.fn(),
  actualizarFeedbackFinal: jest.fn(async () => undefined),
}));
jest.mock('../src/services/darFeedbackService', () => ({ enviarFeedback: jest.fn() }));
const { actualizarFeedbackFinal } = jest.requireMock('../src/services/feedbackService');

const FRASES = {
  punto_fuerte: [{ texto: 'Ha señalado el pompero antes de cogerlo.', segundo: 3 }],
  a_mejorar: [{ texto: 'Espera a que te mire antes de dárselo.', segundo: 42 }],
  foco_semana: [{ texto: 'Practicar tres veces al día.', segundo: 61 }],
};
const RESUMEN = {
  punto_fuerte: 'Ha señalado el pompero antes de cogerlo.',
  a_mejorar: 'Espera a que te mire antes de dárselo.',
  foco_semana: 'Practicar tres veces al día.',
  frases: FRASES,
};

beforeEach(() => jest.clearAllMocks());

describe('Familia · frases del resumen con su minuto (PA «Escuchar el momento de una frase del resumen»)', () => {
  const feedback = (extra: object) => ({
    transcripcion: 'Muy bien, has señalado el pompero…',
    resumen_aprobado: true,
    resumen_escrito: null,
    resumen_estructurado: RESUMEN,
    audio_url: 'tarea-1-123.m4a',
    ...extra,
  });

  it('cada frase lleva su minuto; al pulsar una de «A mejorar», la nota de voz suena desde ese momento', async () => {
    await render(<FeedbackDePractica feedback={feedback({})} />);
    await screen.findByLabelText('Escuchar la nota de voz');

    expect(screen.getAllByTestId('frase-con-momento')).toHaveLength(3);
    expect(screen.getByText('▶ 0:42')).toBeOnTheScreen();
    expect(screen.getByText('▶ 1:01')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Escuchar desde el minuto 0:42: Espera a que te mire antes de dárselo.'));
    await waitFor(() => expect(mockReproductor.play).toHaveBeenCalled());
    expect(mockReproductor.seekTo).toHaveBeenCalledWith(42);
  });

  it('sin nota de voz las frases se ven con su minuto, pero no se pueden pulsar', async () => {
    await render(<FeedbackDePractica feedback={feedback({ audio_url: null })} />);
    expect(screen.getByText('0:42')).toBeOnTheScreen();
    expect(screen.queryByText('▶ 0:42')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Espera a que te mire antes de dárselo.'));
    expect(mockReproductor.seekTo).not.toHaveBeenCalled();
  });

  it('un resumen anterior, sin momentos, se ve igual que antes', async () => {
    const { frases: _sinFrases, ...antiguo } = RESUMEN;
    await render(<FeedbackDePractica feedback={feedback({ resumen_estructurado: antiguo })} />);
    await screen.findByLabelText('Escuchar la nota de voz');
    expect(screen.queryAllByTestId('frase-con-momento')).toHaveLength(0);
    expect(screen.getByText(/Espera a que te mire antes de dárselo\./)).toBeOnTheScreen();
  });

  it('mientras la terapeuta no lo apruebe, la familia no ve las frases (UT 1353)', async () => {
    await render(<FeedbackDePractica feedback={feedback({ resumen_aprobado: false })} />);
    await screen.findByLabelText('Escuchar la nota de voz');
    expect(screen.queryAllByTestId('frase-con-momento')).toHaveLength(0);
  });
});

describe('Familia · barra de la nota de voz (se puede arrastrar)', () => {
  const nota = { transcripcion: 'Muy bien', resumen_aprobado: true, resumen_escrito: null, resumen_estructurado: null, audio_url: 'nota.wav' };
  // La nota dura 1:30 (simulada); la barra mide 300 px
  const abrirBarra = async () => {
    await render(<FeedbackDePractica feedback={nota} />);
    const barra = await screen.findByTestId('barra-nota-de-voz');
    await fireEvent(barra, 'layout', { nativeEvent: { layout: { width: 300, height: 44, x: 0, y: 0 } } });
    return barra;
  };

  it('la familia arrastra el círculo: mientras arrastra ve el minuto y, al soltar, la nota salta ahí', async () => {
    const barra = await abrirBarra();

    await fireEvent(barra, 'responderGrant', { nativeEvent: { locationX: 150 } });
    expect(screen.getByText('0:45 / 1:30')).toBeOnTheScreen();
    expect(mockReproductor.seekTo).not.toHaveBeenCalled();

    await fireEvent(barra, 'responderMove', { nativeEvent: { locationX: 200 } });
    expect(screen.getByText('1:00 / 1:30')).toBeOnTheScreen();

    await fireEvent(barra, 'responderRelease', { nativeEvent: { locationX: 200 } });
    expect(mockReproductor.seekTo).toHaveBeenCalledWith(60);
  });

  it('fuera de la barra no se pasa del principio ni del final', async () => {
    const barra = await abrirBarra();
    await fireEvent(barra, 'responderGrant', { nativeEvent: { locationX: 500 } });
    await fireEvent(barra, 'responderRelease', { nativeEvent: { locationX: 500 } });
    expect(mockReproductor.seekTo).toHaveBeenLastCalledWith(90);
    await fireEvent(barra, 'responderGrant', { nativeEvent: { locationX: -20 } });
    await fireEvent(barra, 'responderRelease', { nativeEvent: { locationX: -20 } });
    expect(mockReproductor.seekTo).toHaveBeenLastCalledWith(0);
  });

  it('con el lector de pantalla se avanza y se retrocede de 5 en 5 segundos', async () => {
    const barra = await abrirBarra();
    expect(barra.props.accessibilityValue).toMatchObject({ min: 0, max: 90, now: 0 });
    await fireEvent(barra, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(mockReproductor.seekTo).toHaveBeenLastCalledWith(5);
    await fireEvent(barra, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(mockReproductor.seekTo).toHaveBeenLastCalledWith(0);
  });
});

describe('Terapeuta · comprueba los momentos antes de aprobar (PA «La terapeuta comprueba los momentos antes de aprobar»)', () => {
  const evidencia: Evidencia = {
    id: 'e1',
    estado: 'por-revisar',
    pacienteId: 'p1',
    nino: 'Niño 1',
    identificador: '11111111',
    modulo: 'Pedir más',
    titulo: 'Pedir más',
    numero: 1,
    instrucciones: null,
    comentarioFamilia: null,
    videoUrl: null,
    fechaEnvio: null,
    nueva: false,
    // Borrador: la nota de voz ya está procesada por la IA y sin aprobar
    feedback: {
      id: 'f1',
      audioUrl: 'f1.m4a',
      transcripcion: 'Muy bien, has señalado el pompero…',
      resumen: RESUMEN,
      resumenAprobado: false,
      resumenEscrito: null,
      enviadoEn: null,
    },
  };

  const abrirAsistente = async () => {
    await render(<RevisionEvidencia evidencia={evidencia} onEnviado={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('desplegar-asistente'));
  };

  it('pulsa el minuto de una frase y oye la nota de voz desde ese momento', async () => {
    await abrirAsistente();
    expect(screen.getByTestId('frase-a_mejorar-0').props.value).toBe('Espera a que te mire antes de dárselo.');
    const minuto = screen.getByLabelText('Escuchar la nota de voz desde el minuto 0:42');
    await waitFor(() => expect(minuto).toBeEnabled()); // cuando la URL de la nota de voz está lista
    await fireEvent.press(minuto);
    await waitFor(() => expect(mockReproductor.play).toHaveBeenCalled());
    expect(mockReproductor.seekTo).toHaveBeenCalledWith(42);
  });

  it('corrige el texto de la frase, aprueba, y la frase corregida conserva su minuto', async () => {
    await abrirAsistente();
    await fireEvent.changeText(screen.getByTestId('frase-a_mejorar-0'), 'Espera a que te mire a la cara.');
    await fireEvent.press(screen.getByLabelText('Aprobar el resumen'));
    await fireEvent.press(screen.getByText('Enviar feedback y marcar revisada'));

    await waitFor(() => expect(actualizarFeedbackFinal).toHaveBeenCalled());
    const [id, tarea, decision] = actualizarFeedbackFinal.mock.calls[0];
    expect([id, tarea]).toEqual(['f1', 'e1']);
    expect(decision.resumen_aprobado).toBe(true);
    expect(decision.resumen_estructurado.a_mejorar).toBe('Espera a que te mire a la cara.');
    expect(decision.resumen_estructurado.frases.a_mejorar).toEqual([{ texto: 'Espera a que te mire a la cara.', segundo: 42 }]);
    expect(decision.resumen_estructurado.frases.punto_fuerte).toEqual(FRASES.punto_fuerte);
  });
});
