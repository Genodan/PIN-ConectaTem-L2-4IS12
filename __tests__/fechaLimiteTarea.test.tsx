import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import InicioFamilia from '../src/app/familia/index';
import MisTareasFamilia from '../src/app/familia/tareas';
import CalendarioHitosScreen from '../src/app/familia/calendario';
import { PracticaFamilia } from '../src/services/panelFamiliaService';

jest.setTimeout(30000);

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: { pacienteId?: string; tareaId?: string } = { pacienteId: 'hugo' };

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, didJustFinish: false, currentTime: 0, duration: 0 }),
}));
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const mockObtenerPracticas = jest.fn();
const mockEnviarPractica = jest.fn();

jest.mock('../src/services/tareasService', () => ({
  obtenerTodosLosPacientes: jest.fn(async () => [{ id: 'hugo', nombre_nino: 'Hugo', nombre_familia: 'Álvarez' }]),
  enviarPractica: (...args: unknown[]) => mockEnviarPractica(...args),
}));

jest.mock('../src/services/panelFamiliaService', () => ({
  ...jest.requireActual('../src/services/panelFamiliaService'),
  obtenerPracticasDelPaciente: (...args: unknown[]) => mockObtenerPracticas(...args),
}));

jest.mock('../src/services/inicioFamiliaService', () => ({
  ...jest.requireActual('../src/services/inicioFamiliaService'),
  obtenerInfoExtraPaciente: jest.fn(async () => ({
    nombreCompleto: 'Hugo Álvarez',
    nombreTerapeuta: 'Elena Martínez',
  })),
}));

const modulo = (id: string, titulo: string) => ({
  id,
  titulo,
  objetivo: `Objetivo de ${titulo}`,
  video_guia_url: null,
  ideas_materiales: ['Espejo'],
});

const HOY_ISO = '2026-12-10';
const AYER_ISO = '2026-12-09';

const TAREA_ULTIMO_DIA: PracticaFamilia = {
  id: 't-ultimo-dia',
  estado: 'pendientes',
  fecha_asignacion: '2026-12-05T10:00:00Z',
  fecha_envio: null,
  fecha_limite: HOY_ISO,
  visto_por_familia_en: '2026-12-06T10:00:00Z',
  modulos: modulo('m-calma', 'El reloj de la calma'),
  feedback: null,
};

const TAREA_VENCIDA: PracticaFamilia = {
  id: 't-vencida',
  estado: 'pendientes',
  fecha_asignacion: '2026-12-01T10:00:00Z',
  fecha_envio: null,
  fecha_limite: AYER_ISO,
  visto_por_familia_en: '2026-12-02T10:00:00Z',
  modulos: modulo('m-espejo', 'El Espejo'),
  feedback: null,
};

const TAREA_COMPLETADA_EN_PLAZO: PracticaFamilia = {
  id: 't-hecha',
  estado: 'completada',
  fecha_asignacion: '2026-12-02T10:00:00Z',
  fecha_envio: '2026-12-08T12:00:00Z',
  fecha_limite: HOY_ISO,
  visto_por_familia_en: '2026-12-03T10:00:00Z',
  modulos: modulo('m-manos', 'Manos a la Obra'),
  feedback: null,
};

describe('Fecha límite de tareas · vista del paciente', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { pacienteId: 'hugo' };
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.useFakeTimers({
      now: new Date(2026, 11, 10, 11, 0, 0), // 10/12/2026
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('en Inicio muestra recordatorio del último día y punto rojo en el calendario para tareas vencidas; si ya está hecha no avisa', async () => {
    mockObtenerPracticas.mockResolvedValue([TAREA_ULTIMO_DIA, TAREA_VENCIDA, TAREA_COMPLETADA_EN_PLAZO]);

    await render(<InicioFamilia />);

    // Recordatorio visible para la tarea que vence hoy (y NO menciona la completada)
    const aviso = await screen.findByTestId('aviso-ultimo-dia');
    expect(within(aviso).getByText(/El reloj de la calma/)).toBeOnTheScreen();
    expect(within(aviso).queryByText(/Manos a la Obra/)).toBeNull();

    // Punto rojo en el día 09/12/2026 del calendario del inicio por la tarea vencida
    expect(screen.getByTestId(`marca-vencida-${AYER_ISO}`)).toBeOnTheScreen();
    expect(screen.getByTestId('leyenda-plazo-vencido')).toBeOnTheScreen();

    // La tarea vencida no aparece como pendiente realizable en «Tu semana, paso a paso»
    const itemsSemana = screen.getAllByTestId('item-tu-semana');
    expect(itemsSemana).toHaveLength(1);
    expect(within(itemsSemana[0]).getByText('Practicar El reloj de la calma.')).toBeOnTheScreen();
  });

  it('si todas las tareas con fecha límite de hoy ya se realizaron, no aparece el recordatorio', async () => {
    mockObtenerPracticas.mockResolvedValue([TAREA_COMPLETADA_EN_PLAZO]);

    await render(<InicioFamilia />);
    await screen.findByText('Hola, familia');

    expect(screen.queryByTestId('aviso-ultimo-dia')).toBeNull();
    expect(screen.queryByTestId(`marca-vencida-${HOY_ISO}`)).toBeNull();
  });

  it('en el Calendario de hitos muestra un punto rojo el día del plazo vencido y explica el estado al pulsarlo', async () => {
    mockObtenerPracticas.mockResolvedValue([TAREA_VENCIDA]);

    await render(<CalendarioHitosScreen />);
    await screen.findByTestId('calendario-hitos');

    expect(screen.getByTestId(`marca-${AYER_ISO}-vencida`)).toBeOnTheScreen();
    expect(screen.getByText('Plazo vencido (no realizada)')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId(`dia-${AYER_ISO}`));
    const tarjeta = screen.getByTestId('tarjeta-dia-practica');
    expect(within(tarjeta).getByText('Plazo vencido')).toBeOnTheScreen();
    expect(within(tarjeta).getByText('Plazo vencido el 09/12/2026')).toBeOnTheScreen();
  });

  it('una vez pasado el plazo, en Mis tareas se bloquea la entrega y no salen los botones de adjuntar, grabar ni enviar', async () => {
    mockParams = { pacienteId: 'hugo', tareaId: 't-vencida' };
    mockObtenerPracticas.mockResolvedValue([TAREA_VENCIDA, TAREA_ULTIMO_DIA]);

    await render(<MisTareasFamilia />);

    expect(await screen.findByTestId('detalle-practica')).toBeOnTheScreen();
    expect(screen.getByTestId('estado-practica')).toHaveTextContent('Plazo vencido');
    const avisoVencido = screen.getByTestId('aviso-plazo-vencido');
    expect(avisoVencido).toBeOnTheScreen();
    expect(within(avisoVencido).getByText(/09\/12\/2026/)).toBeOnTheScreen();

    // No se puede adjuntar, grabar ni enviar
    expect(screen.queryByText(/Seleccionar archivo/)).toBeNull();
    expect(screen.queryByText(/Grabar/)).toBeNull();
    expect(screen.queryByTestId('boton-enviar-evidencia')).toBeNull();
  });

  it('el último día del plazo la tarea todavía se puede realizar y muestra el aviso de último día', async () => {
    mockParams = { pacienteId: 'hugo', tareaId: 't-ultimo-dia' };
    mockObtenerPracticas.mockResolvedValue([TAREA_ULTIMO_DIA]);

    await render(<MisTareasFamilia />);

    expect(await screen.findByTestId('aviso-ultimo-dia-detalle')).toBeOnTheScreen();
    expect(screen.getByText('📁 Seleccionar archivo/vídeo')).toBeOnTheScreen();
    expect(screen.getByText('🎥 Grabar')).toBeOnTheScreen();
    expect(screen.getByTestId('boton-enviar-evidencia')).toBeOnTheScreen();
  });
});
