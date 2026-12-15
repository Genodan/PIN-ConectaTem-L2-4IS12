import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import FalsoLogin from '../src/app/index';
import { USUARIOS_DEMO, elegirPorDefecto } from '../src/sesion/usuariosDemo';

// Falso login de la demo: sin contraseña, cada perfil entra siempre con el mismo usuario.
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));

const mockElegirTerapeuta = jest.fn();
jest.mock('../src/sesion/SesionTerapeuta', () => ({
  useSesionTerapeuta: () => ({ elegirTerapeuta: mockElegirTerapeuta }),
}));

const mockElegirPaciente = jest.fn();
jest.mock('../src/sesion/SesionFamilia', () => ({
  useSesionFamilia: () => ({ elegirPaciente: mockElegirPaciente }),
}));

// Con «reducir movimiento» la pantalla no anima su entrada ni las rayas: así las pruebas no dependen de los tiempos
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

describe('Falso login', () => {
  it('muestra el logotipo, el lema del cartel y los dos perfiles', async () => {
    await render(<FalsoLogin />);
    expect(screen.getByRole('header', { name: 'Kairós' })).toBeOnTheScreen();
    expect(screen.getByText('Acompañamiento, en el momento perfecto.')).toBeOnTheScreen();
    expect(screen.getByText('Elige el tipo de perfil con el que iniciar sesión')).toBeOnTheScreen();
    expect(screen.getByText('Familia')).toBeOnTheScreen();
    expect(screen.getByText('Terapeuta')).toBeOnTheScreen();
  });

  it('la familia entra directamente con la familia de la demo', async () => {
    await render(<FalsoLogin />);
    await fireEvent.press(screen.getByLabelText('Entrar como familia'));
    expect(mockElegirPaciente).toHaveBeenCalledWith(USUARIOS_DEMO.familia);
    expect(mockElegirTerapeuta).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/familia');
  });

  it('la terapeuta entra directamente con la terapeuta de la demo', async () => {
    await render(<FalsoLogin />);
    await fireEvent.press(screen.getByLabelText('Entrar como terapeuta'));
    expect(mockElegirTerapeuta).toHaveBeenCalledWith(USUARIOS_DEMO.terapeuta);
    expect(mockElegirPaciente).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/terapeuta');
  });

  it('por defecto se elige el usuario de la demo y, si no existe, el primero', () => {
    const lista = [{ id: 'a' }, { id: 'demo' }];
    expect(elegirPorDefecto(lista, 'demo')).toBe('demo');
    expect(elegirPorDefecto(lista, 'otro')).toBe('a');
    expect(elegirPorDefecto([], 'demo')).toBeNull();
  });
});
