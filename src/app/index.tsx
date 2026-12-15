import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image, ImageSource } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSesionTerapeuta } from '../sesion/SesionTerapeuta';
import { useSesionFamilia } from '../sesion/SesionFamilia';
import { USUARIOS_DEMO } from '../sesion/usuariosDemo';
import { PATRONES_VECTOR } from '../components/kairos/BloquesInicioFamilia';
import { useEsMovil } from '../hooks/useEsMovil';
import { colores, fuentes, textos } from '../tema/kairos';

// Nueva interfaz (KAIRÓS) · Falso login, inspirado en el cartel del proyecto (Figma, página «Cartel»):
// logotipo «Kairós» grande con su frase, la franja de rayas azules y amarillas y, debajo, los dos perfiles
// como fotos de perfil redondas y centradas.
// Animaciones: todo aparece de forma escalonada al entrar, las rayas se desplazan despacio y cada perfil
// crece y muestra su anillo al pasar el ratón (o al pulsarlo en el móvil). Si el sistema pide reducir el
// movimiento, la pantalla se muestra quieta.
// Sin contraseña: cada perfil entra directamente con su usuario de la demo (src/sesion/usuariosDemo.ts).
// Más adelante lo sustituirá el inicio de sesión de verdad (UT 1092).

const LOGOTIPO = require('../../assets/kairos/kairos-palabra.svg');
const LOGO_K = require('../../assets/kairos/logo-k.svg');
const PROPORCION_LOGOTIPO = 3516 / 923; // ancho / alto del SVG exportado del cartel

type Perfil = {
  clave: 'familia' | 'terapeuta';
  titulo: string;
  ruta: '/familia' | '/terapeuta';
  patron: ImageSource;
};

const PERFILES: Perfil[] = [
  { clave: 'familia', titulo: 'Familia', ruta: '/familia', patron: PATRONES_VECTOR['el-espejo'] },
  { clave: 'terapeuta', titulo: 'Terapeuta', ruta: '/terapeuta', patron: PATRONES_VECTOR['mis-primeras-palabras'] },
];

// Franja de rayas del cartel: una ancha azul y una estrecha amarilla, repetidas hasta el borde
const RAYAS = Array.from({ length: 48 }, (_, i) => i);
const RAYA_AZUL = 40;
const RAYA_AMARILLA = 22;
const RAYA_AZUL_MOVIL = 26;
const RAYA_AMARILLA_MOVIL = 14;

// Orden de aparición: presentación, panel, primer perfil y segundo perfil
const PASOS_ENTRADA = 4;

export default function FalsoLogin() {
  const router = useRouter();
  const esMovil = useEsMovil();
  const { elegirTerapeuta } = useSesionTerapeuta();
  const { elegirPaciente } = useSesionFamilia();

  const [apariciones] = useState(() => Array.from({ length: PASOS_ENTRADA }, () => new Animated.Value(0)));
  const avanceRayas = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelado = false;
    let animaciones: Animated.CompositeAnimation[] = [];
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
      .catch(() => false)
      .then((reducirMovimiento) => {
        if (cancelado) return;
        if (reducirMovimiento) {
          apariciones.forEach((valor) => valor.setValue(1));
          return;
        }
        const entrada = Animated.stagger(
          140,
          apariciones.map((valor) =>
            Animated.timing(valor, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
          ),
        );
        // Las rayas avanzan exactamente un par (azul + amarilla) y vuelven a empezar: el bucle no se nota
        const rayas = Animated.loop(
          Animated.timing(avanceRayas, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: false }),
        );
        animaciones = [entrada, rayas];
        entrada.start();
        rayas.start();
      });
    return () => {
      cancelado = true;
      animaciones.forEach((animacion) => animacion.stop());
    };
  }, [apariciones, avanceRayas]);

  const entrar = (perfil: Perfil) => {
    // Por si antes se cambió de usuario con el selector de los inicios: se vuelve al de la demo
    if (perfil.clave === 'familia') elegirPaciente(USUARIOS_DEMO.familia);
    else elegirTerapeuta(USUARIOS_DEMO.terapeuta);
    router.replace(perfil.ruta);
  };

  const anchoLogotipo = esMovil ? 260 : 440;
  const parDeRayas = esMovil ? RAYA_AZUL_MOVIL + RAYA_AMARILLA_MOVIL : RAYA_AZUL + RAYA_AMARILLA;
  const desplazamientoRayas = avanceRayas.interpolate({ inputRange: [0, 1], outputRange: [0, -parDeRayas] });

  return (
    <ScrollView style={estilos.pantalla} contentContainerStyle={estilos.contenido}>
      <Animated.View style={aparecer(apariciones[0])}>
        <View style={[estilos.cabecera, esMovil && estilos.margenMovil]}>
          <Text style={estilos.etiquetaCabecera}>Atención temprana</Text>
          <Image source={LOGO_K} style={estilos.logoK} contentFit="contain" accessibilityLabel="KAIRÓS" />
        </View>

        <View style={[estilos.presentacion, esMovil ? [estilos.margenMovil, estilos.presentacionMovil] : null]}>
          <View accessible accessibilityRole="header" accessibilityLabel="Kairós">
            <Image
              source={LOGOTIPO}
              style={{ width: anchoLogotipo, height: anchoLogotipo / PROPORCION_LOGOTIPO }}
              contentFit="contain"
            />
          </View>
          <View style={[estilos.textoPresentacion, esMovil && estilos.textoPresentacionMovil]}>
            <Text style={estilos.lema}>Acompañamiento, en el momento perfecto.</Text>
            <Text style={estilos.parrafo}>
              Kairós une a cada familia con su terapeuta durante la atención temprana: organiza las tareas de casa,
              guarda cada práctica y permite dar y recibir feedback a distancia, cuando mejor os venga.
            </Text>
          </View>
        </View>
      </Animated.View>

      <Animated.View style={[estilos.zonaPerfiles, esMovil && estilos.zonaPerfilesMovil, aparecer(apariciones[1])]}>
        <View style={[estilos.rayas, esMovil && estilos.rayasMovil]} pointerEvents="none">
          <Animated.View style={[estilos.filaRayas, { transform: [{ translateX: desplazamientoRayas }] }]}>
            {RAYAS.map((i) => (
              <React.Fragment key={i}>
                <View style={[estilos.rayaAzul, { width: esMovil ? RAYA_AZUL_MOVIL : RAYA_AZUL }]} />
                <View style={[estilos.rayaAmarilla, { width: esMovil ? RAYA_AMARILLA_MOVIL : RAYA_AMARILLA }]} />
              </React.Fragment>
            ))}
          </Animated.View>
        </View>

        <View style={[estilos.panel, esMovil && estilos.panelMovil]}>
          <Text style={[textos.tituloSeccion, estilos.centrado, esMovil && estilos.tituloSeccionMovil]}>
            ¿Con qué perfil entras?
          </Text>
          <Text style={[estilos.parrafo, estilos.centrado]}>Elige el tipo de perfil con el que iniciar sesión</Text>
          <View style={[estilos.perfiles, esMovil && estilos.perfilesMovil]}>
            {PERFILES.map((perfil, i) => (
              <PerfilRedondo
                key={perfil.clave}
                perfil={perfil}
                esMovil={esMovil}
                aparicion={apariciones[2 + i]}
                onPress={() => entrar(perfil)}
              />
            ))}
          </View>
        </View>
      </Animated.View>
    </ScrollView>
  );
}

// Entrada suave: de transparente y algo más abajo a su sitio
const aparecer = (valor: Animated.Value) => ({
  opacity: valor,
  transform: [{ translateY: valor.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
});

// Foto de perfil redonda con el patrón de un módulo. Al pasar el ratón (o pulsarla) crece, aparece un anillo
// negro alrededor y, debajo del nombre, la pastilla «Entrar».
const PerfilRedondo = ({
  perfil,
  esMovil,
  aparicion,
  onPress,
}: {
  perfil: Perfil;
  esMovil: boolean;
  aparicion: Animated.Value;
  onPress: () => void;
}) => {
  const [encima, setEncima] = useState(false);
  const animHover = useRef(new Animated.Value(0)).current;

  const primerRenderRef = useRef(true);
  useEffect(() => {
    if (primerRenderRef.current) {
      primerRenderRef.current = false;
      return;
    }
    const animacion = Animated.timing(animHover, {
      toValue: encima ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animacion.start();
    return () => animacion.stop();
  }, [encima, animHover]);

  const escalaEntrada = aparicion.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const escalaHover = animHover.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const escalaPatron = animHover.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });
  const desplazamientoPastilla = animHover.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] });

  const diametro = esMovil ? 120 : 168;

  return (
    <Animated.View style={{ opacity: aparicion, transform: [{ scale: escalaEntrada }] }}>
      <Pressable
        testID={`entrar-${perfil.clave}`}
        accessibilityRole="button"
        accessibilityLabel={`Entrar como ${perfil.clave}`}
        onPress={onPress}
        onHoverIn={() => setEncima(true)}
        onHoverOut={() => setEncima(false)}
        onPressIn={() => setEncima(true)}
        onPressOut={() => setEncima(false)}
        style={estilos.perfil}
      >
        <Animated.View style={{ transform: [{ scale: escalaHover }] }}>
          <View style={[estilos.circulo, { width: diametro, height: diametro, borderRadius: diametro / 2 }]}>
            <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: escalaPatron }] }]}>
              <Image source={perfil.patron} style={StyleSheet.absoluteFill} contentFit="cover" />
            </Animated.View>
          </View>
          <Animated.View
            pointerEvents="none"
            style={[
              estilos.anillo,
              { borderRadius: (diametro + 16) / 2, opacity: animHover },
            ]}
          />
        </Animated.View>

        <Text style={[estilos.nombrePerfil, esMovil && estilos.nombrePerfilMovil]}>{perfil.titulo}</Text>
        <Animated.View
          pointerEvents="none"
          style={[estilos.pastilla, { opacity: animHover, transform: [{ translateY: desplazamientoPastilla }] }]}
        >
          <Text style={estilos.textoPastilla}>Entrar</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
};

const MARGEN = 58;
const MARGEN_MOVIL = 20;

const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.blanco },
  contenido: { flexGrow: 1 },
  margenMovil: { paddingHorizontal: MARGEN_MOVIL },
  centrado: { textAlign: 'center' },

  // Cabecera del cartel: rótulo pequeño a la izquierda y la «K’» a la derecha
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: MARGEN,
    paddingTop: 28,
  },
  etiquetaCabecera: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto },
  logoK: { width: 36, height: 33 },

  // Logotipo grande y, a su lado, la frase y el párrafo (en móvil, uno debajo del otro)
  presentacion: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 48,
    paddingHorizontal: MARGEN,
    paddingTop: 44,
    paddingBottom: 48,
  },
  presentacionMovil: { flexDirection: 'column', alignItems: 'flex-start', gap: 20, paddingTop: 28, paddingBottom: 32 },
  textoPresentacion: { flex: 1, minWidth: 300, maxWidth: 480, gap: 6 },
  textoPresentacionMovil: { flex: 0, minWidth: 0, maxWidth: '100%' },
  lema: { fontFamily: fuentes.bold, fontSize: 16, color: colores.texto },
  parrafo: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 21, color: colores.textoSecundario },

  // Franja de rayas y panel gris, con las esquinas de arriba redondeadas
  zonaPerfiles: {
    flex: 1,
    marginHorizontal: MARGEN,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: 'hidden',
  },
  zonaPerfilesMovil: { marginHorizontal: MARGEN_MOVIL, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  rayas: { height: 64, overflow: 'hidden' },
  rayasMovil: { height: 40 },
  filaRayas: { flexDirection: 'row', height: '100%' },
  rayaAzul: { backgroundColor: colores.azul },
  rayaAmarilla: { backgroundColor: colores.amarillo },
  panel: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colores.fondo,
    paddingHorizontal: 40,
    paddingTop: 44,
    paddingBottom: 64,
    gap: 6,
  },
  panelMovil: { paddingHorizontal: 16, paddingTop: 28, paddingBottom: 40 },
  tituloSeccionMovil: { fontSize: 20 },

  // Los dos perfiles, centrados y uno al lado del otro (también en el móvil)
  perfiles: { flexDirection: 'row', justifyContent: 'center', gap: 72, marginTop: 36 },
  perfilesMovil: { gap: 28, marginTop: 24 },
  perfil: { alignItems: 'center', gap: 14, padding: 8 },
  circulo: { overflow: 'hidden', backgroundColor: colores.blanco },
  anillo: { position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderWidth: 3, borderColor: colores.negro },
  nombrePerfil: { fontFamily: fuentes.titulo, fontSize: 28, lineHeight: 34, color: colores.texto, marginTop: 6 },
  nombrePerfilMovil: { fontSize: 22, lineHeight: 28 },
  pastilla: { backgroundColor: colores.negro, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6 },
  textoPastilla: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.blanco },
});
