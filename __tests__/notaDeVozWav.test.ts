// UT 1402: la nota de voz se pasa a WAV para que el navegador pueda saltar al minuto de cada frase
import { Platform } from 'react-native';
import { bytesWav, notaDeVozParaSaltar } from '../src/services/notaDeVozWav';

const texto = (vista: DataView, desde: number, largo: number) =>
  String.fromCharCode(...Array.from({ length: largo }, (_, i) => vista.getUint8(desde + i)));

describe('bytesWav', () => {
  it('escribe una cabecera WAV mono de 16 kHz y 16 bits con las muestras detrás', () => {
    const vista = new DataView(bytesWav(new Float32Array([0, 1, -1, 2])));
    expect(vista.byteLength).toBe(44 + 4 * 2);
    expect(texto(vista, 0, 4)).toBe('RIFF');
    expect(texto(vista, 8, 4)).toBe('WAVE');
    expect(vista.getUint16(22, true)).toBe(1); // mono
    expect(vista.getUint32(24, true)).toBe(16000);
    expect(vista.getUint16(34, true)).toBe(16);
    expect(vista.getUint32(40, true)).toBe(8);
    expect(vista.getInt16(44, true)).toBe(0);
    expect(vista.getInt16(46, true)).toBe(0x7fff);
    expect(vista.getInt16(48, true)).toBe(-0x8000);
    expect(vista.getInt16(50, true)).toBe(0x7fff); // fuera de rango: se limita
  });
});

describe('notaDeVozParaSaltar', () => {
  it('en el móvil deja la grabación como está (ya es un m4a con índice)', async () => {
    expect(Platform.OS).not.toBe('web');
    await expect(notaDeVozParaSaltar('file:///nota.m4a')).resolves.toBe('file:///nota.m4a');
  });
});
