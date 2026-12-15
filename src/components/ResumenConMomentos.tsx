import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { supabase } from '../utils/supabase';
import { ClaveApartado, Frase, FrasesPorApartado, formatearMomento } from '../services/momentosResumen';
import { colores, fuentes, textos } from '../tema/kairos';

// UT 1402 — Enlazar el resumen con la nota de voz.
// Cada frase del resumen lleva el minuto de la nota de voz en que la terapeuta lo dijo; al pulsarlo,
// la nota de voz empieza a sonar en ese momento.

// ---------------------------------------------------------------------------------------------
// Familia: frases del resumen aprobado. Toda la fila se puede pulsar (zona táctil de 44 px).
// ---------------------------------------------------------------------------------------------
export const FrasesConMomento = ({
  frases,
  onEscuchar,
}: {
  frases: Frase[];
  onEscuchar?: (segundo: number) => void; // sin nota de voz cargada, las frases se ven pero no suenan
}) => (
  <View style={estilos.listaFamilia}>
    {frases.map((frase, i) => {
      const segundo = frase.segundo;
      const sePuedeEscuchar = segundo !== null && !!onEscuchar;
      return (
        <Pressable
          key={i}
          testID="frase-con-momento"
          accessibilityRole={sePuedeEscuchar ? 'button' : 'text'}
          accessibilityLabel={
            sePuedeEscuchar ? `Escuchar desde el minuto ${formatearMomento(segundo)}: ${frase.texto}` : frase.texto
          }
          disabled={!sePuedeEscuchar}
          onPress={() => segundo !== null && onEscuchar?.(segundo)}
          style={({ pressed }) => [estilos.filaFamilia, pressed && estilos.pulsada]}
        >
          {segundo !== null ? (
            <View style={[estilos.momentoFamilia, !sePuedeEscuchar && estilos.momentoSinAudio]}>
              <Text style={[estilos.textoMomentoFamilia, !sePuedeEscuchar && estilos.textoSinAudio]}>
                {sePuedeEscuchar ? '▶ ' : ''}
                {formatearMomento(segundo)}
              </Text>
            </View>
          ) : null}
          <Text style={estilos.fraseFamilia}>{frase.texto}</Text>
        </Pressable>
      );
    })}
  </View>
);

// ---------------------------------------------------------------------------------------------
// Terapeuta: la nota de voz que acaba de grabar (archivo local) o la del borrador (ruta del bucket)
// ---------------------------------------------------------------------------------------------
const esUrlDirecta = (ruta: string) => /^(https?:|blob:|file:|data:)/.test(ruta);

export const useNotaDeVoz = (ruta: string | null) => {
  const [url, setUrl] = useState<string | null>(ruta && esUrlDirecta(ruta) ? ruta : null);

  useEffect(() => {
    let activo = true;
    if (!ruta) setUrl(null);
    else if (esUrlDirecta(ruta)) setUrl(ruta);
    else {
      setUrl(null);
      supabase.storage
        .from('feedbacks')
        .createSignedUrl(ruta.replace(/^feedbacks\//, ''), 3600)
        .then(({ data }) => activo && setUrl(data?.signedUrl ?? null))
        .catch(() => undefined);
    }
    return () => {
      activo = false;
    };
  }, [ruta]);

  const reproductor = useAudioPlayer(url);
  const estado = useAudioPlayerStatus(reproductor);

  const escucharDesde = async (segundo: number) => {
    await reproductor.seekTo(segundo);
    reproductor.play();
  };
  const parar = () => reproductor.pause();

  return { lista: !!url, sonando: !!estado?.playing, escucharDesde, parar };
};

// El panel del asistente con los tres apartados. Los apartados con frases se corrigen frase a frase
// (cada una conserva su minuto); los que no tienen frases («Sin indicaciones») se corrigen como antes.
export const ResumenEditableConMomentos = ({
  apartados,
  resumen,
  frases,
  rutaAudio,
  editable,
  descartado,
  onCambiarTexto,
  onCambiarFrase,
}: {
  apartados: { clave: ClaveApartado; titulo: string }[];
  resumen: Record<ClaveApartado, string>;
  frases: FrasesPorApartado;
  rutaAudio: string | null;
  editable: boolean;
  descartado: boolean;
  onCambiarTexto: (clave: ClaveApartado, texto: string) => void;
  onCambiarFrase: (clave: ClaveApartado, indice: number, texto: string) => void;
}) => {
  const nota = useNotaDeVoz(rutaAudio);
  const [activa, setActiva] = useState<string | null>(null);

  const alPulsarMomento = (id: string, segundo: number) => {
    if (nota.sonando && activa === id) {
      nota.parar();
      setActiva(null);
      return;
    }
    setActiva(id);
    nota.escucharDesde(segundo);
  };

  return (
    <>
      <Text style={[textos.cuerpo, estilos.ayuda]}>
        Pulsa el minuto de una frase para oír ese momento de tu nota de voz.
      </Text>
      {apartados.map(({ clave, titulo }) => (
        <View key={clave} style={estilos.apartado}>
          <Text style={estilos.tituloApartado}>{titulo}</Text>
          {frases[clave].length ? (
            frases[clave].map((frase, i) => {
              const id = `${clave}-${i}`;
              const sonandoEsta = nota.sonando && activa === id;
              return (
                <View key={i} style={estilos.filaTerapeuta}>
                  {frase.segundo !== null ? (
                    <Pressable
                      testID={`momento-${id}`}
                      accessibilityRole="button"
                      accessibilityLabel={
                        sonandoEsta
                          ? 'Parar la nota de voz'
                          : `Escuchar la nota de voz desde el minuto ${formatearMomento(frase.segundo)}`
                      }
                      disabled={!nota.lista}
                      onPress={() => alPulsarMomento(id, frase.segundo as number)}
                      style={[estilos.momentoTerapeuta, sonandoEsta && estilos.momentoSonando, !nota.lista && estilos.apagado]}
                    >
                      <Text style={[estilos.textoMomentoTerapeuta, sonandoEsta && estilos.textoSonando]}>
                        {sonandoEsta ? '❚❚ ' : '▶ '}
                        {formatearMomento(frase.segundo)}
                      </Text>
                    </Pressable>
                  ) : (
                    <View style={estilos.sinMomento} />
                  )}
                  <TextInput
                    testID={`frase-${id}`}
                    accessibilityLabel={`${titulo}, frase ${i + 1}`}
                    style={[textos.cuerpo, estilos.entrada, estilos.flex, descartado && estilos.descartado]}
                    multiline
                    value={frase.texto}
                    onChangeText={(t) => onCambiarFrase(clave, i, t)}
                    editable={editable}
                  />
                </View>
              );
            })
          ) : (
            <TextInput
              testID={`resumen-${clave}`}
              accessibilityLabel={titulo}
              style={[textos.cuerpo, estilos.entrada, descartado && estilos.descartado]}
              multiline
              value={resumen[clave]}
              onChangeText={(t) => onCambiarTexto(clave, t)}
              editable={editable}
            />
          )}
        </View>
      ))}
    </>
  );
};

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  // Familia (dentro del resumen amarillo): la misma pastilla negra del minuto que ve la terapeuta
  listaFamilia: { gap: 8 },
  filaFamilia: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, borderRadius: 8 },
  pulsada: { opacity: 0.7 },
  momentoFamilia: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.negro,
  },
  textoMomentoFamilia: { fontFamily: fuentes.bold, fontSize: 14, color: colores.blanco },
  // Sin nota de voz cargada no se puede pulsar: pastilla blanca
  momentoSinAudio: { backgroundColor: colores.blanco },
  textoSinAudio: { color: colores.texto },
  fraseFamilia: { ...textos.cuerpo, flex: 1, lineHeight: 20 },
  // Terapeuta (panel «Asistente de IA»)
  ayuda: { color: colores.texto },
  apartado: { gap: 8 },
  tituloApartado: { fontFamily: fuentes.bold, fontSize: 20, color: colores.texto },
  filaTerapeuta: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  momentoTerapeuta: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.negro,
  },
  momentoSonando: { backgroundColor: colores.verde },
  textoMomentoTerapeuta: { fontFamily: fuentes.bold, fontSize: 14, color: colores.blanco },
  textoSonando: { color: colores.blanco },
  apagado: { opacity: 0.4 },
  sinMomento: { width: 72 },
  entrada: {
    minHeight: 44,
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
    textAlignVertical: 'top',
  },
  descartado: { opacity: 0.5 },
});
