import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import InicioFamilia from '../src/app/familia/tareas';
import { obtenerTodosLosPacientes, obtenerTareasPendientes, enviarPractica } from '../src/services/tareasService';
import { obtenerPracticasDelPaciente } from '../src/services/panelFamiliaService';

jest.mock('../src/services/tareasService', () => ({
  obtenerTodosLosPacientes: jest.fn(),
  obtenerTareasPendientes: jest.fn(),
  enviarPractica: jest.fn(),
}));

// UT 1141: la pantalla lee todas las prácticas del paciente con este servicio
jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: jest.fn(),
}));

// La pantalla incluye el feedback de la terapeuta (FeedbackDePractica), que usa el reproductor de audio:
// se simula, porque el módulo nativo de expo-audio no existe en las pruebas.
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, didJustFinish: false, currentTime: 0, duration: 0 }),
}));

jest.mock('../src/components/VerFeedback', () => ({
  VerFeedback: () => null,
}));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

const mockAlert = jest.spyOn(Alert, 'alert');

describe('Entrega de Tarea - Grabar y Enviar Vídeo', () => {
  const pacientesMock = [
    { id: 'pac-1', nombre_nino: 'Lucas', nombre_familia: 'García' },
  ];

  const tareasMock = [
    {
      id: 'tarea-101',
      estado: 'pendientes',
      modulos: {
        titulo: 'Contacto Visual',
        objetivo: 'Mantener la mirada 5 segundos',
        ideas_materiales: ['Burbujas'],
        video_guia_url: 'https://video.guia/101',
      },
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (obtenerTodosLosPacientes as jest.Mock).mockResolvedValue(pacientesMock);
    (obtenerTareasPendientes as jest.Mock).mockResolvedValue(tareasMock);
    (obtenerPracticasDelPaciente as jest.Mock).mockResolvedValue(tareasMock);
  });

  it('muestra el botón de grabar al lado de seleccionar archivo al desplegar una tarea', async () => {
    const screen = await render(<InicioFamilia />);

    const cabeceraTarea = await screen.findByText('Contacto Visual');
    fireEvent.press(cabeceraTarea);

    expect(await screen.findByText('Adjuntar archivo')).toBeOnTheScreen();
    expect(await screen.findByText('Grabar vídeo')).toBeOnTheScreen();
  });

  it('muestra notificación de activar la cámara al pulsar grabar', async () => {
    const screen = await render(<InicioFamilia />);

    const cabeceraTarea = await screen.findByText('Contacto Visual');
    fireEvent.press(cabeceraTarea);

    const botonGrabar = await screen.findByText('Grabar vídeo');
    fireEvent.press(botonGrabar);

    expect(mockAlert).toHaveBeenCalledWith(
      'Activar cámara',
      expect.stringContaining('activar la cámara'),
      expect.any(Array)
    );
  });

  it('solicita permisos y lanza la cámara para grabar al confirmar la notificación', async () => {
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///videos/tarea_grabada.mp4', fileName: 'tarea_grabada.mp4' }],
    });

    const screen = await render(<InicioFamilia />);

    const cabeceraTarea = await screen.findByText('Contacto Visual');
    fireEvent.press(cabeceraTarea);

    const botonGrabar = await screen.findByText('Grabar vídeo');
    fireEvent.press(botonGrabar);

    // Obtenemos los botones pasados a Alert.alert
    const alertCalls = mockAlert.mock.calls;
    const ultimoAlert = alertCalls[alertCalls.length - 1];
    const botones = ultimoAlert[2] as Array<{ text: string; onPress?: () => void }>;
    const botonConfirmar = botones.find((b) => b.text === 'Activar cámara');

    expect(botonConfirmar).toBeDefined();

    // Pulsamos "Activar cámara" en la alerta
    botonConfirmar?.onPress?.();

    await waitFor(() => {
      expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          mediaTypes: ['videos'],
        })
      );
    });

    // El vídeo queda adjuntado
    expect(await screen.findByText('tarea_grabada.mp4')).toBeOnTheScreen();
    expect(screen.getByText(/Vídeo grabado:/)).toBeOnTheScreen();
  });

  it('permite enviar la práctica una vez el vídeo grabado queda adjuntado', async () => {
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///videos/tarea_grabada.mp4', fileName: 'tarea_grabada.mp4' }],
    });
    (enviarPractica as jest.Mock).mockResolvedValue({ id: 'tarea-101', estado: 'completada' });

    const screen = await render(<InicioFamilia />);

    const cabeceraTarea = await screen.findByText('Contacto Visual');
    fireEvent.press(cabeceraTarea);

    const botonGrabar = await screen.findByText('Grabar vídeo');
    fireEvent.press(botonGrabar);

    const alertCalls = mockAlert.mock.calls;
    const botones = alertCalls[alertCalls.length - 1][2] as Array<{ text: string; onPress?: () => void }>;
    const botonConfirmar = botones.find((b) => b.text === 'Activar cámara');
    botonConfirmar?.onPress?.();

    await screen.findByText('tarea_grabada.mp4');

    // Pulsamos "Enviar evidencia"
    const botonEnviar = screen.getByText('Enviar evidencia');
    fireEvent.press(botonEnviar);

    await waitFor(() => {
      // Se envía la URI completa del vídeo (no solo su nombre): el servicio la necesita para leer el archivo
      expect(enviarPractica).toHaveBeenCalledWith('tarea-101', 'file:///videos/tarea_grabada.mp4', '');
    });
  });

  it('permite activar la cámara y grabar directamente desde el modal visible en pantalla', async () => {
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///videos/tarea_modal.mp4', fileName: 'tarea_modal.mp4' }],
    });

    const screen = await render(<InicioFamilia />);

    const cabeceraTarea = await screen.findByText('Contacto Visual');
    fireEvent.press(cabeceraTarea);

    const botonGrabar = await screen.findByText('Grabar vídeo');
    fireEvent.press(botonGrabar);

    // El modal en pantalla muestra la notificación visible
    expect(await screen.findByText('Activar la cámara')).toBeOnTheScreen();
    expect(
      screen.getByText('Se va a activar la cámara para comenzar a grabar el vídeo de la tarea.')
    ).toBeOnTheScreen();

    // Pulsamos el botón "Activar y Grabar" del modal
    const botonActivarModal = screen.getByText('Activar y grabar');
    fireEvent.press(botonActivarModal);

    await waitFor(() => {
      expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
    });

    expect(await screen.findByText('tarea_modal.mp4')).toBeOnTheScreen();
  });

  // Avisos dentro de la tarjeta (estilo KAIRÓS) en lugar de las alertas del navegador
  const grabarConLaCamaraDelMovil = async (screen: Awaited<ReturnType<typeof render>>) => {
    await fireEvent.press(await screen.findByText('Contacto Visual'));
    await fireEvent.press(await screen.findByText('Grabar vídeo'));
    const botones = mockAlert.mock.calls[mockAlert.mock.calls.length - 1][2] as Array<{ text: string; onPress?: () => void }>;
    botones.find((b) => b.text === 'Activar cámara')?.onPress?.();
    await screen.findByText('tarea_grabada.mp4');
  };

  it('al grabar, el aviso de vídeo adjuntado sale dentro de la tarjeta y no como alerta', async () => {
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///videos/tarea_grabada.mp4', fileName: 'tarea_grabada.mp4' }],
    });
    const screen = await render(<InicioFamilia />);
    await grabarConLaCamaraDelMovil(screen);

    expect(screen.getByTestId('aviso-tarea')).toHaveTextContent('Vídeo adjuntado. Ya puedes enviarlo con «Enviar evidencia».');
    expect(mockAlert.mock.calls.some(([titulo]) => titulo === 'Vídeo grabado')).toBe(false);

    // Al quitar el vídeo, el aviso desaparece
    await fireEvent.press(screen.getByLabelText('Quitar el archivo adjunto'));
    expect(screen.queryByTestId('aviso-tarea')).toBeNull();
  });

  it('si el envío falla, se explica en la tarjeta y la práctica sigue abierta para reintentarlo', async () => {
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///videos/tarea_grabada.mp4', fileName: 'tarea_grabada.mp4' }],
    });
    (enviarPractica as jest.Mock).mockRejectedValue(new Error('No se pudo subir el vídeo'));
    const screen = await render(<InicioFamilia />);
    await grabarConLaCamaraDelMovil(screen);

    await fireEvent.press(screen.getByText('Enviar evidencia'));

    await waitFor(() => expect(screen.getByTestId('aviso-tarea')).toHaveTextContent('No se pudo subir el vídeo'));
    expect(screen.getByText('tarea_grabada.mp4')).toBeOnTheScreen();
    expect(mockAlert.mock.calls.some(([titulo]) => titulo === 'Error')).toBe(false);
  });
});
