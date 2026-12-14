// UT 1402 — La nota de voz se guarda en WAV para poder saltar a un minuto concreto.
//
// En la web la grabadora (MediaRecorder) produce un WebM sin duración ni índice: Chrome lo reproduce,
// pero ignora cualquier salto (currentTime) y la nota empieza siempre desde el principio o sigue donde
// estaba. Comprobado el 14/12/2026 con una nota real: duración «Infinity» y el evento «seeked» no llega.
// Convertida a WAV (mono, 16 kHz, 16 bits) la misma nota salta bien al segundo pedido, en la pantalla de
// la terapeuta y en la de la familia. 16 kHz basta para la voz y para Gemini: unos 32 KB por segundo,
// así una nota de 5 minutos ocupa ~10 MB, el máximo que acepta procesar-feedback.
import { Platform } from 'react-native';

const HZ = 16000;

// Cabecera RIFF/WAVE de 44 bytes + las muestras en PCM de 16 bits (little endian)
export const bytesWav = (muestras: Float32Array, hz = HZ): ArrayBuffer => {
  const vista = new DataView(new ArrayBuffer(44 + muestras.length * 2));
  const texto = (desde: number, valor: string) => {
    for (let i = 0; i < valor.length; i++) vista.setUint8(desde + i, valor.charCodeAt(i));
  };
  texto(0, 'RIFF');
  vista.setUint32(4, 36 + muestras.length * 2, true);
  texto(8, 'WAVE');
  texto(12, 'fmt ');
  vista.setUint32(16, 16, true); // tamaño del bloque fmt
  vista.setUint16(20, 1, true); // PCM
  vista.setUint16(22, 1, true); // mono
  vista.setUint32(24, hz, true);
  vista.setUint32(28, hz * 2, true); // bytes por segundo
  vista.setUint16(32, 2, true); // bytes por muestra
  vista.setUint16(34, 16, true); // bits por muestra
  texto(36, 'data');
  vista.setUint32(40, muestras.length * 2, true);
  muestras.forEach((valor, i) => {
    const limitado = Math.max(-1, Math.min(1, valor));
    vista.setInt16(44 + i * 2, limitado < 0 ? limitado * 0x8000 : limitado * 0x7fff, true);
  });
  return vista.buffer;
};

export const codificarWav = (muestras: Float32Array, hz = HZ): Blob =>
  new Blob([bytesWav(muestras, hz)], { type: 'audio/wav' });

// Devuelve la URL (blob:) de la nota en WAV. En el móvil la grabadora ya da un m4a con índice, así que
// se deja igual; y si el navegador no puede convertirla, también: la nota se oye, aunque sin saltos.
export const notaDeVozParaSaltar = async (uri: string): Promise<string> => {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.OfflineAudioContext) return uri;
  let contexto: AudioContext | null = null;
  try {
    const datos = await (await fetch(uri)).arrayBuffer();
    contexto = new AudioContext();
    const original = await contexto.decodeAudioData(datos);
    // OfflineAudioContext mezcla los canales en uno y cambia la frecuencia a 16 kHz
    const salida = new OfflineAudioContext(1, Math.max(1, Math.ceil(original.duration * HZ)), HZ);
    const fuente = salida.createBufferSource();
    fuente.buffer = original;
    fuente.connect(salida.destination);
    fuente.start();
    const mono = (await salida.startRendering()).getChannelData(0);
    return URL.createObjectURL(codificarWav(mono));
  } catch (e) {
    console.warn('No se pudo pasar la nota de voz a WAV, se sube tal cual:', e);
    return uri;
  } finally {
    contexto?.close().catch(() => undefined);
  }
};
