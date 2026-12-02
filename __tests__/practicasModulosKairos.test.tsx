import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import PracticasTerapeuta from '../src/app/terapeuta/practicas';
import * as modulosService from '../src/services/modulosService';

jest.setTimeout(30000);

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

const mockAlCambiarDatos = jest.fn();
jest.mock('../src/sesion/SesionTerapeuta', () => ({
  useSesionTerapeuta: () => ({
    terapeutas: [{ id: 'ter-elena', nombre: 'Elena Martínez' }],
    terapeutaActual: 'ter-elena',
    nombreActual: 'Elena Martínez',
    cargando: false,
    elegirTerapeuta: jest.fn(),
    datosVersion: 0,
    alCambiarDatos: mockAlCambiarDatos,
  }),
}));

// Simplificamos el reproductor para comprobar fácilmente qué URL recibe la vista previa en vivo
jest.mock('../src/components/ReproductorVideoGuia', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ReproductorVideoGuia: ({ url }: { url?: string | null }) => (
      <Text testID="mock-reproductor-video">{`PREVIEW:${url ?? ''}`}</Text>
    ),
  };
});

jest.mock('../src/services/modulosService', () => ({
  ...jest.requireActual('../src/services/modulosService'),
  obtenerModulosPropiosDeTerapeuta: jest.fn(),
  crearModulo: jest.fn(),
  actualizarModulo: jest.fn(),
  subirVideoGuia: jest.fn(),
}));

const mockObtenerPropios = modulosService.obtenerModulosPropiosDeTerapeuta as jest.Mock;
const mockCrear = modulosService.crearModulo as jest.Mock;
const mockActualizar = modulosService.actualizarModulo as jest.Mock;
const mockSubirVideo = modulosService.subirVideoGuia as jest.Mock;

describe('Nueva interfaz KAIRÓS · Crear y editar módulos personalizados (Prácticas)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('crea un módulo personalizado con nombre, objetivo, ideas de materiales (chips) y vista previa de enlace de vídeo', async () => {
    mockObtenerPropios.mockResolvedValue([]);
    const moduloCreado = {
      id: 'mod-nuevo-1',
      titulo: 'Juegos de imitación',
      objetivo: 'Reforzar la pronunciación y la escucha activa',
      ideas_materiales: ['Espejo pequeño', 'Tarjetas'],
      video_guia_url: 'https://youtu.be/dQw4w9WgXcQ',
      terapeuta_id: 'ter-elena',
    };
    mockCrear.mockResolvedValue(moduloCreado);

    await render(<PracticasTerapeuta />);

    expect(await screen.findByText('Prepara el siguiente módulo')).toBeOnTheScreen();
    expect(screen.getByText('Espacio para vista previa del vídeo')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('input-titulo-modulo'), 'Juegos de imitación');
    await fireEvent.changeText(
      screen.getByTestId('input-objetivo-modulo'),
      'Reforzar la pronunciación y la escucha activa',
    );
    await fireEvent.changeText(
      screen.getByTestId('input-materiales-modulo'),
      'Espejo pequeño, Tarjetas, Pompero',
    );

    // Aparecen las píldoras de materiales y se puede quitar una con un clic
    const chips = screen.getByTestId('chips-materiales-modulo');
    expect(within(chips).getByText('Espejo pequeño ×')).toBeOnTheScreen();
    await fireEvent.press(within(chips).getByText('Pompero ×'));
    expect(screen.queryByText('Pompero ×')).toBeNull();

    // Pegar enlace de YouTube actualiza la vista previa en vivo
    await fireEvent.changeText(
      screen.getByTestId('input-video-guia'),
      'https://youtu.be/dQw4w9WgXcQ',
    );
    expect(screen.getByTestId('mock-reproductor-video')).toHaveTextContent(
      'PREVIEW:https://youtu.be/dQw4w9WgXcQ',
    );

    mockObtenerPropios.mockResolvedValue([moduloCreado]);
    await fireEvent.press(screen.getByTestId('boton-guardar-modulo'));

    expect(mockCrear).toHaveBeenCalledWith({
      titulo: 'Juegos de imitación',
      objetivo: 'Reforzar la pronunciación y la escucha activa',
      ideas_materiales: ['Espejo pequeño', 'Tarjetas'],
      video_guia_url: 'https://youtu.be/dQw4w9WgXcQ',
      terapeuta_id: 'ter-elena',
    });
    expect(mockAlCambiarDatos).toHaveBeenCalled();
    expect(await screen.findByText(/creado correctamente/)).toBeOnTheScreen();
  });

  it('permite adjuntar un archivo de vídeo local, previsualizarlo y subirlo al guardar', async () => {
    mockObtenerPropios.mockResolvedValue([]);
    const { getDocumentAsync } = require('expo-document-picker');
    getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/guia.mp4', name: 'guia.mp4', size: 2 * 1024 * 1024 }],
    });
    mockSubirVideo.mockResolvedValue('guia_123_guia.mp4');
    mockCrear.mockResolvedValue({
      id: 'mod-2',
      titulo: 'Caja sensorial',
      objetivo: 'Exploración táctil',
      ideas_materiales: [],
      video_guia_url: 'guia_123_guia.mp4',
      terapeuta_id: 'ter-elena',
    });

    await render(<PracticasTerapeuta />);
    await screen.findByTestId('editor-modulo-kairos');

    await fireEvent.changeText(screen.getByTestId('input-titulo-modulo'), 'Caja sensorial');
    await fireEvent.changeText(screen.getByTestId('input-objetivo-modulo'), 'Exploración táctil');

    await fireEvent.press(screen.getByTestId('boton-adjuntar-video'));
    expect(await screen.findByText('guia.mp4')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-reproductor-video')).toHaveTextContent('PREVIEW:file:///cache/guia.mp4');

    await fireEvent.press(screen.getByTestId('boton-guardar-modulo'));

    expect(mockSubirVideo).toHaveBeenCalledWith('file:///cache/guia.mp4', 'guia.mp4');
    expect(mockCrear).toHaveBeenCalledWith(
      expect.objectContaining({ video_guia_url: 'guia_123_guia.mp4' }),
    );
  });

  it('en «Editar módulo» muestra el listado de módulos propios y al pulsar uno se amplía al editor completo', async () => {
    const modInicial = {
      id: 'mod-encajables',
      titulo: 'Juego de encajables',
      objetivo: 'Motricidad fina',
      ideas_materiales: ['Cubos', 'Cesta'],
      video_guia_url: 'guia_encajables.mp4',
      terapeuta_id: 'ter-elena',
    };
    mockObtenerPropios.mockResolvedValue([modInicial]);

    await render(<PracticasTerapeuta />);
    await screen.findByTestId('editor-modulo-kairos');

    // Cambiar al slider «Editar módulo»: aparece el listado de módulos personalizados
    await fireEvent.press(screen.getByTestId('tab-editar-modulo'));
    expect(await screen.findByTestId('listado-editar-modulos')).toBeOnTheScreen();
    expect(screen.getByText('Juego de encajables')).toBeOnTheScreen();

    // Al pulsar sobre el módulo se amplía a la misma interfaz de 2 columnas con sus datos y vista previa del vídeo
    await fireEvent.press(screen.getByTestId('item-editar-modulo-mod-encajables'));
    expect(await screen.findByTestId('editor-modulo-kairos')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Juego de encajables')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Motricidad fina')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-reproductor-video')).toHaveTextContent('PREVIEW:guia_encajables.mp4');

    // Editar y guardar actualiza el módulo y vuelve al listado mostrando la versión nueva (y no la anterior)
    await fireEvent.changeText(screen.getByTestId('input-titulo-modulo'), 'Juego de encajables v2');
    await fireEvent.changeText(screen.getByTestId('input-objetivo-modulo'), 'Coordinación ojo-mano');

    const modActualizado = {
      ...modInicial,
      titulo: 'Juego de encajables v2',
      objetivo: 'Coordinación ojo-mano',
    };
    mockActualizar.mockResolvedValue(modActualizado);
    mockObtenerPropios.mockResolvedValue([modActualizado]);

    await fireEvent.press(screen.getByTestId('boton-guardar-modulo'));

    expect(mockActualizar).toHaveBeenCalledWith('mod-encajables', 'ter-elena', {
      titulo: 'Juego de encajables v2',
      objetivo: 'Coordinación ojo-mano',
      ideas_materiales: ['Cubos', 'Cesta'],
      video_guia_url: 'guia_encajables.mp4',
    });

    // Al guardar vuelve al listado con la versión actualizada
    expect(await screen.findByTestId('listado-editar-modulos')).toBeOnTheScreen();
    expect(screen.getByText('Juego de encajables v2')).toBeOnTheScreen();
    expect(screen.queryByText('Motricidad fina')).toBeNull();
    expect(mockAlCambiarDatos).toHaveBeenCalled();
  });
});
