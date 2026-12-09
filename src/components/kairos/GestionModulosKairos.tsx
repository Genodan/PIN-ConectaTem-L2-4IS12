import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  Modulo,
  actualizarModulo,
  crearModulo,
  obtenerModulosPropiosDeTerapeuta,
  subirVideoGuia,
} from '../../services/modulosService';
import { ReproductorVideoGuia } from '../ReproductorVideoGuia';
import { colores, fuentes, textos } from '../../tema/kairos';

type Modo = 'crear' | 'editar';
type Mensaje = { tipo: 'ok' | 'error'; texto: string };

interface ArchivoVideoLocal {
  uri: string;
  name: string;
  size?: number;
}

const formatearTamano = (bytes?: number) => {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const esUrlYouTube = (url: string) => {
  const lower = url.toLowerCase();
  return lower.includes('youtube.com') || lower.includes('youtu.be');
};

const parsearMateriales = (texto: string): string[] =>
  texto
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

// Icono decorativo de líneas de descripción (similar al del cuadro de descripción de Figma)
const IconoLineasTexto = () => (
  <View style={estilos.iconoLineas} pointerEvents="none">
    <View style={[estilos.lineaIcono, { width: 14 }]} />
    <View style={[estilos.lineaIcono, { width: 14 }]} />
    <View style={[estilos.lineaIcono, { width: 10 }]} />
  </View>
);

// Nueva interfaz KAIRÓS · Gestión de módulos personalizados en la pestaña «Prácticas» de la terapeuta.
// Reutiliza el esqueleto de dos columnas de Figma: izquierda (slider Crear/Editar + datos del módulo)
// y derecha (Material de apoyo con vista previa en vivo del vídeo guía + resumen y botones de guardado).
export const GestionModulosKairos = ({
  terapeutaIdActual,
  onModuloCambiado,
}: {
  terapeutaIdActual: string;
  onModuloCambiado?: () => void;
}) => {
  const { width } = useWindowDimensions();
  const esEscritorio = width >= 920;

  const [modo, setModo] = useState<Modo>('crear');
  const [modulosPropios, setModulosPropios] = useState<Modulo[]>([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);

  // En modo «editar», si moduloEnEdicion es null se muestra el listado; al elegir uno se amplía al editor completo
  const [moduloEnEdicion, setModuloEnEdicion] = useState<Modulo | null>(null);

  // Campos del formulario
  const [titulo, setTitulo] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [materialesTexto, setMaterialesTexto] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [archivoVideo, setArchivoVideo] = useState<ArchivoVideoLocal | null>(null);

  // Animación del slider superior «Crear módulo» | «Editar módulo»
  const [anchoSlider, setAnchoSlider] = useState(400);
  const animSlider = useRef(new Animated.Value(0)).current;
  const primerRenderSlider = useRef(true);

  useEffect(() => {
    const destino = modo === 'crear' ? 0 : 1;
    if (primerRenderSlider.current) {
      primerRenderSlider.current = false;
      animSlider.setValue(destino);
      return;
    }
    const anim = Animated.timing(animSlider, {
      toValue: destino,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [modo, animSlider]);

  const cargarModulos = useCallback(async () => {
    if (!terapeutaIdActual) return;
    setCargandoLista(true);
    try {
      const datos = await obtenerModulosPropiosDeTerapeuta(terapeutaIdActual);
      setModulosPropios(datos || []);
    } catch (error: any) {
      setMensaje({ tipo: 'error', texto: error?.message || 'Error al cargar los módulos personalizados.' });
    } finally {
      setCargandoLista(false);
    }
  }, [terapeutaIdActual]);

  const limpiarCampos = useCallback(() => {
    setModuloEnEdicion(null);
    setTitulo('');
    setObjetivo('');
    setMaterialesTexto('');
    setVideoUrl('');
    setArchivoVideo(null);
  }, []);

  useEffect(() => {
    limpiarCampos();
    setModo('crear');
    setMensaje(null);
    cargarModulos();
  }, [cargarModulos, limpiarCampos]);

  const cambiarModo = (nuevoModo: Modo) => {
    if (nuevoModo === modo) return;
    setMensaje(null);
    limpiarCampos();
    setModo(nuevoModo);
  };

  const abrirEdicionModulo = (modulo: Modulo) => {
    setModuloEnEdicion(modulo);
    setTitulo(modulo.titulo);
    setObjetivo(modulo.objetivo);
    setMaterialesTexto(
      Array.isArray(modulo.ideas_materiales)
        ? modulo.ideas_materiales.join(', ')
        : ((modulo.ideas_materiales as unknown as string) || ''),
    );
    setVideoUrl(modulo.video_guia_url || '');
    setArchivoVideo(null);
    setMensaje(null);
  };

  const volverAlListado = () => {
    limpiarCampos();
    setMensaje(null);
  };

  const quitarMaterial = (indice: number) => {
    const lista = parsearMateriales(materialesTexto);
    lista.splice(indice, 1);
    setMaterialesTexto(lista.join(', '));
  };

  const seleccionarArchivoVideo = async () => {
    try {
      const resultado = await DocumentPicker.getDocumentAsync({
        type: ['video/*', 'video/mp4', 'video/quicktime', 'video/webm'],
        copyToCacheDirectory: true,
      });

      if (!resultado.canceled && resultado.assets && resultado.assets.length > 0) {
        const file = resultado.assets[0];
        setArchivoVideo({
          uri: file.uri,
          name: file.name,
          size: file.size,
        });
        setVideoUrl('');
      }
    } catch {
      setMensaje({ tipo: 'error', texto: 'No se pudo seleccionar el archivo de vídeo.' });
    }
  };

  const quitarVideo = () => {
    setArchivoVideo(null);
    setVideoUrl('');
  };

  const guardar = async () => {
    if (!titulo.trim()) {
      setMensaje({ tipo: 'error', texto: 'El nombre del módulo es obligatorio.' });
      return;
    }
    if (!objetivo.trim()) {
      setMensaje({ tipo: 'error', texto: 'El objetivo del módulo es obligatorio.' });
      return;
    }

    setGuardando(true);
    setMensaje(null);

    try {
      let urlFinalVideo: string | null = videoUrl.trim() || null;

      if (archivoVideo) {
        urlFinalVideo = await subirVideoGuia(archivoVideo.uri, archivoVideo.name);
      }

      const ideasArray = parsearMateriales(materialesTexto);

      if (modo === 'editar' && moduloEnEdicion) {
        await actualizarModulo(moduloEnEdicion.id, terapeutaIdActual, {
          titulo: titulo.trim(),
          objetivo: objetivo.trim(),
          ideas_materiales: ideasArray,
          video_guia_url: urlFinalVideo,
        });
        const nombreGuardado = titulo.trim();
        limpiarCampos();
        await cargarModulos();
        setMensaje({
          tipo: 'ok',
          texto: `Módulo «${nombreGuardado}» actualizado correctamente.`,
        });
        onModuloCambiado?.();
      } else {
        await crearModulo({
          titulo: titulo.trim(),
          objetivo: objetivo.trim(),
          ideas_materiales: ideasArray,
          video_guia_url: urlFinalVideo,
          terapeuta_id: terapeutaIdActual,
        });
        const nombreGuardado = titulo.trim();
        limpiarCampos();
        await cargarModulos();
        setMensaje({
          tipo: 'ok',
          texto: `Módulo «${nombreGuardado}» creado correctamente. Ya está disponible en tus módulos personalizados.`,
        });
        onModuloCambiado?.();
      }
    } catch (error: any) {
      setMensaje({ tipo: 'error', texto: error?.message || 'Error al guardar el módulo.' });
    } finally {
      setGuardando(false);
    }
  };

  const materialesChips = useMemo(() => parsearMateriales(materialesTexto), [materialesTexto]);
  const urlPreview = archivoVideo ? archivoVideo.uri : videoUrl.trim() || null;
  const mostrandoEditor = modo === 'crear' || moduloEnEdicion !== null;

  const anchoPill = Math.max(0, (anchoSlider - 4) / 2);
  const translateXSlider = animSlider.interpolate({
    inputRange: [0, 1],
    outputRange: [0, anchoPill],
  });

  // Slider reutilizado arriba de la columna izquierda (tanto en Crear, en Listado de Editar y en Editor ampliado)
  const renderSlider = () => (
    <View
      style={estilos.sliderContenedor}
      accessibilityRole="tablist"
      onLayout={(e) => setAnchoSlider(e.nativeEvent.layout.width)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          estilos.sliderIndicador,
          {
            width: anchoPill,
            transform: [{ translateX: translateXSlider }],
          },
        ]}
      />
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: modo === 'crear' }}
        testID="tab-crear-modulo"
        style={estilos.sliderTab}
        onPress={() => cambiarModo('crear')}
      >
        <Text style={[estilos.sliderTexto, modo === 'crear' && estilos.sliderTextoActivo]}>
          Crear módulo
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: modo === 'editar' }}
        testID="tab-editar-modulo"
        style={estilos.sliderTab}
        onPress={() => cambiarModo('editar')}
      >
        <Text style={[estilos.sliderTexto, modo === 'editar' && estilos.sliderTextoActivo]}>
          Editar módulo
        </Text>
      </Pressable>
    </View>
  );

  // Vista 1: Listado de módulos personalizados en modo «Editar módulo» (antes de ampliar uno)
  if (!mostrandoEditor) {
    return (
      <View style={estilos.tarjetaListadoUnica} testID="listado-editar-modulos">
        <View style={estilos.sliderEnListado}>{renderSlider()}</View>

        <View style={estilos.cabeceraListado}>
          <View style={estilos.flex}>
            <Text style={estilos.subtituloEstado}>Tus módulos personalizados</Text>
            <Text style={estilos.descripcionListado}>
              Selecciona un módulo para ampliarlo y editar su nombre, objetivo, materiales o vídeo guía.
            </Text>
          </View>
          <View style={estilos.contadorBadge}>
            <Text style={estilos.textoContador}>
              {`${modulosPropios.length} ${modulosPropios.length === 1 ? 'módulo' : 'módulos'}`}
            </Text>
          </View>
        </View>

        {mensaje ? (
          <View style={[estilos.avisoCaja, mensaje.tipo === 'ok' ? estilos.avisoOk : estilos.avisoError]}>
            <Text style={mensaje.tipo === 'ok' ? estilos.textoAvisoOk : estilos.textoAvisoError}>
              {mensaje.texto}
            </Text>
          </View>
        ) : null}

        {cargandoLista ? (
          <ActivityIndicator size="small" color={colores.verde} style={{ marginVertical: 28 }} />
        ) : modulosPropios.length === 0 ? (
          <View style={estilos.vacioCaja}>
            <Text style={estilos.vacioTexto}>
              Todavía no tienes módulos personalizados creados.
            </Text>
            <Pressable
              accessibilityRole="button"
              testID="boton-ir-a-crear-modulo"
              style={estilos.botonPrincipalVerde}
              onPress={() => cambiarModo('crear')}
            >
              <Text style={estilos.textoBotonVerde}>Crear mi primer módulo</Text>
            </Pressable>
          </View>
        ) : (
          <View style={estilos.listaModulos}>
            {modulosPropios.map((mod) => {
              const materiales = Array.isArray(mod.ideas_materiales)
                ? mod.ideas_materiales.filter(Boolean)
                : [];
              return (
                <Pressable
                  key={mod.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar módulo ${mod.titulo}`}
                  testID={`item-editar-modulo-${mod.id}`}
                  style={({ hovered }: any) => [
                    estilos.filaModuloListado,
                    hovered && estilos.filaModuloListadoHover,
                  ]}
                  onPress={() => abrirEdicionModulo(mod)}
                >
                  <View style={estilos.infoModuloListado}>
                    <Text style={estilos.tituloModuloListado}>{mod.titulo}</Text>
                    <Text style={estilos.objetivoModuloListado} numberOfLines={2}>
                      {mod.objetivo}
                    </Text>
                    <View style={estilos.metaModuloListado}>
                      <Text style={estilos.metaItem}>
                        {materiales.length > 0
                          ? `${materiales.length} ${materiales.length === 1 ? 'material' : 'materiales'}`
                          : 'Sin materiales'}
                      </Text>
                      <Text style={estilos.metaSeparador}>·</Text>
                      <Text style={estilos.metaItem}>
                        {mod.video_guia_url ? 'Con vídeo guía' : 'Sin vídeo guía'}
                      </Text>
                    </View>
                  </View>
                  <Text style={estilos.enlaceEditarListado}>Editar →</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  }

  // Vista 2: Interfaz completa de 2 columnas (Crear módulo o Editar módulo ampliado)
  const resumenArchivo = archivoVideo
    ? {
        nombre: archivoVideo.name,
        detalle: [formatearTamano(archivoVideo.size), 'Vídeo local'].filter(Boolean).join(' · '),
      }
    : videoUrl.trim()
      ? {
          nombre: esUrlYouTube(videoUrl) ? 'Vídeo de YouTube' : videoUrl.trim(),
          detalle: esUrlYouTube(videoUrl) ? 'YouTube' : 'Vídeo guía',
        }
      : null;

  return (
    <View style={[estilos.columnas, !esEscritorio && estilos.columnasApiladas]} testID="editor-modulo-kairos">
      {/* COLUMNA IZQUIERDA: Slider + Datos del módulo (Nombre, Objetivo, Ideas de materiales) */}
      <View style={estilos.tarjetaIzquierda}>
        {renderSlider()}

        <View style={estilos.cabeceraEditor}>
          <Text style={[estilos.subtituloEstado, estilos.flex]}>
            {modo === 'editar' && moduloEnEdicion
              ? `Editar · ${moduloEnEdicion.titulo}`
              : 'Crear · Módulo personalizado'}
          </Text>
          {modo === 'editar' && moduloEnEdicion ? (
            <Pressable
              accessibilityRole="button"
              testID="boton-volver-listado-modulos"
              onPress={volverAlListado}
              hitSlop={8}
            >
              <Text style={estilos.enlaceVolver}>← Volver al listado</Text>
            </Pressable>
          ) : null}
        </View>

        {mensaje ? (
          <View style={[estilos.avisoCaja, mensaje.tipo === 'ok' ? estilos.avisoOk : estilos.avisoError]}>
            <Text style={mensaje.tipo === 'ok' ? estilos.textoAvisoOk : estilos.textoAvisoError}>
              {mensaje.texto}
            </Text>
          </View>
        ) : null}

        {/* Título / Nombre del módulo */}
        <View style={estilos.grupoCampo}>
          <Text style={estilos.etiquetaCampo}>Nombre del módulo</Text>
          <TextInput
            testID="input-titulo-modulo"
            accessibilityLabel="Nombre del módulo"
            style={estilos.entradaTexto}
            placeholder="Ej: Juegos de imitación de gestos y sonidos"
            placeholderTextColor={colores.grisOscuro}
            value={titulo}
            onChangeText={setTitulo}
            editable={!guardando}
          />
        </View>

        {/* Objetivo / Descripción */}
        <View style={estilos.grupoCampo}>
          <Text style={estilos.etiquetaCampo}>Objetivo</Text>
          <View style={estilos.cajaTextarea}>
            <IconoLineasTexto />
            <TextInput
              testID="input-objetivo-modulo"
              accessibilityLabel="Objetivo del módulo"
              style={estilos.textarea}
              placeholder="Describe el objetivo terapéutico y en qué consiste la actividad para ayudar a la familia..."
              placeholderTextColor={colores.grisOscuro}
              value={objetivo}
              onChangeText={setObjetivo}
              multiline
              numberOfLines={6}
              textAlignVertical="top"
              editable={!guardando}
            />
          </View>
        </View>

        {/* Ideas de materiales + píldoras visuales */}
        <View style={estilos.grupoCampo}>
          <Text style={estilos.etiquetaCampo}>Ideas de materiales (separadas por comas)</Text>
          <TextInput
            testID="input-materiales-modulo"
            accessibilityLabel="Ideas de materiales"
            style={estilos.entradaTexto}
            placeholder="Ej: Bloques de madera, Caja sensorial, Pompero"
            placeholderTextColor={colores.grisOscuro}
            value={materialesTexto}
            onChangeText={setMaterialesTexto}
            editable={!guardando}
          />
          {materialesChips.length > 0 ? (
            <View style={estilos.filaChips} testID="chips-materiales-modulo">
              {materialesChips.map((item, idx) => (
                <Pressable
                  key={`${item}-${idx}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar material ${item}`}
                  style={estilos.chipMaterial}
                  onPress={() => quitarMaterial(idx)}
                  disabled={guardando}
                >
                  <Text style={estilos.textoChipMaterial}>{`${item} ×`}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={estilos.ayudaCampo}>
              Añade materiales cotidianos separados por comas para sugerirlos a las familias.
            </Text>
          )}
        </View>
      </View>

      {/* COLUMNA DERECHA: Material de apoyo (Vídeo guía + Vista previa) + Antes de guardar */}
      <View style={[estilos.tarjetaDerecha, !esEscritorio && estilos.tarjetaDerechaMovil]}>
        <View style={estilos.seccionDerecha}>
          <Text style={estilos.tituloDerecha}>Material de apoyo</Text>

          {/* Vista previa del vídeo guía */}
          <View style={estilos.marcoVistaPrevia} testID="vista-previa-video-modulo">
            {urlPreview ? (
              <View style={estilos.contenedorReproductor}>
                <ReproductorVideoGuia url={urlPreview} />
              </View>
            ) : (
              <View style={estilos.placeholderVistaPrevia}>
                <Text style={estilos.iconoPlaceholder}>🎬</Text>
                <Text style={estilos.textoPlaceholder}>Espacio para vista previa del vídeo</Text>
              </View>
            )}
          </View>

          {/* Estado del archivo / enlace actual */}
          {resumenArchivo ? (
            <View style={estilos.filaResumenVideo}>
              <Text style={estilos.nombreArchivoVideo} numberOfLines={1}>
                {resumenArchivo.nombre}
              </Text>
              <View style={estilos.accionesVideo}>
                <Text style={estilos.metaVideo}>{resumenArchivo.detalle}</Text>
                <Text style={estilos.metaVideo}>·</Text>
                <Pressable
                  accessibilityRole="button"
                  testID="boton-quitar-video"
                  onPress={quitarVideo}
                  disabled={guardando}
                >
                  <Text style={estilos.enlaceQuitarVideo}>Quitar archivo</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Campo para pegar enlace de YouTube o URL de vídeo */}
          <TextInput
            testID="input-video-guia"
            accessibilityLabel="Enlace del vídeo guía"
            style={estilos.entradaTexto}
            placeholder="Pega un enlace de YouTube o URL de vídeo..."
            placeholderTextColor={colores.grisOscuro}
            value={videoUrl}
            onChangeText={(texto) => {
              setVideoUrl(texto);
              if (texto.trim() && archivoVideo) setArchivoVideo(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!guardando}
          />

          {/* Botón con borde verde para adjuntar archivo local al bucket videos-guia */}
          <Pressable
            accessibilityRole="button"
            testID="boton-adjuntar-video"
            style={({ hovered }: any) => [
              estilos.botonAdjuntarVerde,
              hovered && estilos.botonAdjuntarVerdeHover,
              guardando && estilos.desactivado,
            ]}
            onPress={seleccionarArchivoVideo}
            disabled={guardando}
          >
            <Text style={estilos.textoBotonAdjuntarVerde}>
              {archivoVideo ? 'Cambiar vídeo adjunto' : 'Adjuntar archivo de vídeo'}
            </Text>
          </Pressable>

          <Text style={estilos.ayudaCampo}>
            Enlace de YouTube, URL directa o archivo de vídeo (MP4, MOV, WebM).
          </Text>
        </View>

        {/* Bloque inferior «Antes de guardar» */}
        <View style={estilos.seccionAntesEnviar}>
          <Text style={estilos.tituloDerecha}>Antes de guardar</Text>

          <Text style={estilos.resumenFinal}>
            {[
              titulo.trim() || 'Sin título todavía',
              `${materialesChips.length} ${materialesChips.length === 1 ? 'material' : 'materiales'}`,
              urlPreview ? 'Con vídeo guía' : 'Sin vídeo guía',
            ].join(' · ')}
          </Text>

          <Text style={estilos.ayudaCampo}>
            {modo === 'editar'
              ? 'Los cambios actualizarán el módulo existente y sustituirán la versión anterior.'
              : 'Este módulo se guardará en tu catálogo privado para asignarlo a tus pacientes.'}
          </Text>

          <View style={estilos.filaBotonesFinal}>
            <Pressable
              accessibilityRole="button"
              testID="boton-cancelar-modulo"
              style={[estilos.botonSecundario, guardando && estilos.desactivado]}
              onPress={modo === 'editar' ? volverAlListado : limpiarCampos}
              disabled={guardando}
            >
              <Text style={estilos.textoBotonSecundario}>
                {modo === 'editar' ? 'Cancelar' : 'Limpiar'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              testID="boton-guardar-modulo"
              style={[estilos.botonPrincipalVerde, estilos.flex, guardando && estilos.desactivado]}
              onPress={guardar}
              disabled={guardando}
            >
              <Text style={estilos.textoBotonVerde}>
                {guardando
                  ? 'Guardando...'
                  : modo === 'editar'
                    ? 'Guardar cambios'
                    : 'Crear módulo'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
};

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  columnas: {
    flexDirection: 'row',
    gap: 24,
    alignItems: 'flex-start',
  },
  columnasApiladas: {
    flexDirection: 'column',
  },
  tarjetaIzquierda: {
    flex: 1.25,
    width: '100%',
    backgroundColor: colores.blanco,
    borderRadius: 24,
    padding: 28,
    gap: 20,
  },
  tarjetaDerecha: {
    width: 440,
    backgroundColor: colores.blanco,
    borderRadius: 24,
    padding: 28,
    gap: 28,
    justifyContent: 'space-between',
  },
  tarjetaDerechaMovil: {
    width: '100%',
  },

  // Slider Crear / Editar
  sliderContenedor: {
    height: 48, // cada pestaña mide 44 px de alto (zona táctil)
    borderRadius: 12,
    backgroundColor: colores.fondo,
    flexDirection: 'row',
    padding: 2,
    position: 'relative',
  },
  sliderIndicador: {
    position: 'absolute',
    top: 2,
    left: 2,
    bottom: 2,
    borderRadius: 10,
    backgroundColor: colores.azul,
  },
  sliderTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  sliderTexto: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.textoSecundario,
  },
  sliderTextoActivo: {
    fontFamily: fuentes.semibold,
    color: colores.texto,
  },

  // Cabecera del editor
  cabeceraEditor: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  subtituloEstado: {
    fontFamily: fuentes.bold,
    fontSize: 20,
    color: colores.texto,
  },
  enlaceVolver: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: colores.verde,
  },

  // Avisos ok / error
  avisoCaja: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  avisoOk: {
    backgroundColor: '#EBF8F4',
    borderColor: '#A7DEC9',
  },
  textoAvisoOk: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: colores.verdeOscuro,
  },
  avisoError: {
    backgroundColor: '#FDF1EE',
    borderColor: '#F5B7A8',
  },
  textoAvisoError: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: colores.rojo,
  },

  // Campos de formulario
  grupoCampo: {
    gap: 8,
  },
  etiquetaCampo: {
    fontFamily: fuentes.regular,
    fontSize: 13,
    color: colores.textoSecundario,
  },
  entradaTexto: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.texto,
    backgroundColor: colores.blanco,
    borderWidth: 1,
    borderColor: colores.bordeCabecera,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 46,
  },
  cajaTextarea: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colores.blanco,
    borderWidth: 1,
    borderColor: colores.bordeCabecera,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 148,
  },
  iconoLineas: {
    gap: 4,
    paddingTop: 4,
  },
  lineaIcono: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colores.negro,
  },
  textarea: {
    flex: 1,
    fontFamily: fuentes.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colores.texto,
    minHeight: 124,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  ayudaCampo: {
    fontFamily: fuentes.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colores.grisOscuro,
  },

  // Chips de materiales (estética de píldoras de la parte inferior de Figma)
  filaChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  chipMaterial: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#8FB3C7',
    backgroundColor: colores.blanco,
  },
  textoChipMaterial: {
    fontFamily: fuentes.regular,
    fontSize: 12,
    color: colores.texto,
  },

  // Columna derecha: Material de apoyo + Vista previa
  seccionDerecha: {
    gap: 14,
  },
  tituloDerecha: {
    fontFamily: fuentes.bold,
    fontSize: 20,
    color: colores.texto,
  },
  marcoVistaPrevia: {
    borderRadius: 16,
    backgroundColor: '#DCEEFB',
    minHeight: 210,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  contenedorReproductor: {
    padding: 8,
  },
  placeholderVistaPrevia: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 210,
  },
  iconoPlaceholder: {
    fontSize: 28,
  },
  textoPlaceholder: {
    fontFamily: fuentes.regular,
    fontSize: 13,
    color: colores.textoSecundario,
    textAlign: 'center',
  },
  filaResumenVideo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nombreArchivoVideo: {
    flex: 1,
    fontFamily: fuentes.regular,
    fontSize: 13,
    color: colores.texto,
  },
  accionesVideo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaVideo: {
    fontFamily: fuentes.regular,
    fontSize: 12,
    color: colores.grisOscuro,
  },
  enlaceQuitarVideo: {
    fontFamily: fuentes.semibold,
    fontSize: 12,
    color: colores.texto,
  },
  botonAdjuntarVerde: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colores.verde,
    backgroundColor: colores.blanco,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  botonAdjuntarVerdeHover: {
    backgroundColor: '#EBF8F4',
  },
  textoBotonAdjuntarVerde: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.texto,
  },

  // Bloque Antes de guardar
  seccionAntesEnviar: {
    gap: 12,
    paddingTop: 4,
  },
  resumenFinal: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: colores.texto,
  },
  filaBotonesFinal: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  botonSecundario: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colores.verde,
    backgroundColor: colores.blanco,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  textoBotonSecundario: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.texto,
  },
  botonPrincipalVerde: {
    height: 48,
    borderRadius: 10,
    backgroundColor: colores.verde,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  textoBotonVerde: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.blanco,
  },
  desactivado: {
    opacity: 0.5,
  },

  // Listado en modo «Editar módulo»
  tarjetaListadoUnica: {
    backgroundColor: colores.blanco,
    borderRadius: 24,
    padding: 28,
    gap: 20,
  },
  sliderEnListado: {
    maxWidth: 520,
  },
  cabeceraListado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  descripcionListado: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.textoSecundario,
    marginTop: 4,
  },
  contadorBadge: {
    backgroundColor: colores.fondo,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  textoContador: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: colores.texto,
  },
  vacioCaja: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 16,
  },
  vacioTexto: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.textoSecundario,
    textAlign: 'center',
  },
  listaModulos: {
    gap: 12,
  },
  filaModuloListado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    padding: 18,
    borderRadius: 16,
    backgroundColor: colores.fondo,
    borderWidth: 1,
    borderColor: '#E4E3E8',
  },
  filaModuloListadoHover: {
    backgroundColor: '#EBF4FB',
    borderColor: colores.azul,
  },
  infoModuloListado: {
    flex: 1,
    gap: 4,
  },
  tituloModuloListado: {
    fontFamily: fuentes.bold,
    fontSize: 17,
    color: colores.texto,
  },
  objetivoModuloListado: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.textoSecundario,
  },
  metaModuloListado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  metaItem: {
    fontFamily: fuentes.semibold,
    fontSize: 12,
    color: colores.grisOscuro,
  },
  metaSeparador: {
    color: colores.grisOscuro,
  },
  enlaceEditarListado: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.verde,
  },
});
