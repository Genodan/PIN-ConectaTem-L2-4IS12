import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image, ImageSource } from 'expo-image';
import { colores, fuentes, textos } from '../../tema/kairos';
import { ZONA_TACTIL_MINIMA, useEsMovil } from '../../hooks/useEsMovil';
import { CabeceraSeccion, ResumenIndicadores, avatarDe } from './BloquesInicioTerapeuta';
import { Aviso, BotonPrincipal, BotonSecundario, CampoTexto, MensajesNuevos } from './Comunes';
import { PATRONES_VECTOR } from './BloquesInicioFamilia';
import { patronDeModulo } from '../../services/inicioTerapeutaService';
import { colorBaseDePatron, patronDeModuloOAzar } from '../../services/inicioFamiliaService';
import {
  EstadoHistorial,
  FichaPaciente as DatosFicha,
  NotaDelPaciente,
  edadYNacimiento,
  fechaDeNota,
  subtituloDeModulo,
} from '../../services/pacientesTerapeutaService';
import { ModuloResumen } from '../../services/practicasService';
import { formatearFechaLimite, mananaDesde } from '../../services/plazoTareaService';
import { formatearFecha } from '../../services/calendarioService';
import { CalendarioMes } from '../CalendarioFechas';

// Ficha del niño seleccionado (Figma: «Ficha del paciente seleccionado»)

const NOTAS_VISIBLES = 2;
const TAREAS_VISIBLES = 4;

interface Props {
  ficha: DatosFicha;
  modulos: ModuloResumen[];
  modulosAsignados: string[];
  moduloCambiando: string | null;
  avisoModulos: string | null;
  hoy?: Date;
  // Niño traspasado a otra terapeuta («Archivados»): se ve todo, pero no se puede cambiar nada
  soloLectura?: { traspasadoA: string; fecha: string } | null;
  onEditar: () => void;
  onVerTodasLasNotas: () => void;
  // Mensajes con la familia (UT 1139): sin esta función no se muestra el botón
  mensajesSinLeer?: number;
  onVerMensajes?: () => void;
  onAsignarPractica?: () => void;
  onCrearPractica?: (moduloId: string, instrucciones: string, fechaFin: string) => Promise<void>;
  onCambiarModulo: (moduloId: string, asignar: boolean) => void;
}

export const FichaPaciente = ({
  ficha,
  modulos,
  modulosAsignados,
  moduloCambiando,
  avisoModulos,
  hoy,
  soloLectura,
  onEditar,
  onVerTodasLasNotas,
  mensajesSinLeer = 0,
  onVerMensajes,
  onAsignarPractica,
  onCrearPractica,
  onCambiarModulo,
}: Props) => {
  const { datos } = ficha;
  const [historialCompleto, setHistorialCompleto] = useState(false);
  // Desplegable «Asignar nueva práctica» dentro de la ficha: se actualiza al instante al cambiar módulos abajo
  const [asignarAbierto, setAsignarAbierto] = useState(false);
  const [menuModuloAbierto, setMenuModuloAbierto] = useState(false);
  const [moduloElegido, setModuloElegido] = useState<string | null>(null);
  const [fechaFin, setFechaFin] = useState<Date | null>(null);
  const [calendarioAbierto, setCalendarioAbierto] = useState(false);
  const [instrucciones, setInstrucciones] = useState('');
  const [creandoPractica, setCreandoPractica] = useState(false);
  const [avisoPractica, setAvisoPractica] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  // Solo se pueden elegir días a partir de mañana (hoy y días anteriores quedan bloqueados)
  const minFechaLimite = useMemo(() => mananaDesde(hoy), [hoy]);

  // Lógica de módulos asignables a una tarea:
  // si el paciente tiene uno o varios módulos asignados, aparecen solo esos;
  // si no tiene ninguno asignado, aparecen todos los comunes y personalizados del terapeuta.
  const modulosParaTarea = useMemo(
    () => (modulosAsignados.length > 0 ? modulos.filter((m) => modulosAsignados.includes(m.id)) : modulos),
    [modulos, modulosAsignados],
  );

  // Sincronización automática cuando se asignan/desasignan módulos abajo con el desplegable abierto
  useEffect(() => {
    setModuloElegido((actual) => {
      if (actual && modulosParaTarea.some((m) => m.id === actual)) return actual;
      return modulosParaTarea[0]?.id ?? null;
    });
  }, [modulosParaTarea]);

  const abrirOCerrarAsignar = () => {
    if (!onCrearPractica && onAsignarPractica) {
      onAsignarPractica();
      return;
    }
    setAvisoPractica(null);
    setAsignarAbierto((abierto) => !abierto);
  };

  const confirmarAsignacionPractica = async () => {
    if (!onCrearPractica || !moduloElegido || creandoPractica) return;
    setCreandoPractica(true);
    setAvisoPractica(null);
    try {
      const fechaTexto = fechaFin ? formatearFecha(fechaFin) : '';
      await onCrearPractica(moduloElegido, instrucciones, fechaTexto);
      const tituloMod = modulosParaTarea.find((m) => m.id === moduloElegido)?.titulo ?? 'el módulo';
      setFechaFin(null);
      setCalendarioAbierto(false);
      setInstrucciones('');
      setAvisoPractica({ tipo: 'ok', texto: `Práctica «${tituloMod}» asignada a ${datos.nombreNino}.` });
    } catch (e) {
      setAvisoPractica({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo asignar la práctica.' });
    } finally {
      setCreandoPractica(false);
    }
  };

  const esMovil = useEsMovil();
  const nombreCompleto = [datos.nombreNino, datos.apellidos].filter(Boolean).join(' ');
  const edad = edadYNacimiento(datos.fechaNacimiento, hoy);
  const tareas = historialCompleto ? ficha.historial : ficha.historial.slice(0, TAREAS_VISIBLES);

  return (
    <View style={[estilos.ficha, esMovil && estilos.fichaMovil]} testID="ficha-paciente">
      {soloLectura ? (
        <View style={estilos.avisoArchivado} testID="aviso-archivado">
          <Text style={textos.cuerpoSemibold}>{`Traspasado a ${soloLectura.traspasadoA} el ${fechaDeNota(soloLectura.fecha)}`}</Text>
          <Text style={textos.cuerpo}>Ficha en solo lectura: ya no es paciente tuyo.</Text>
        </View>
      ) : null}

      {/* Datos personales */}
      <View style={estilos.datos}>
        <View style={[estilos.cabecera, esMovil && estilos.cabeceraMovil]}>
          <View style={[estilos.foto, esMovil && estilos.fotoMovil]}>
            <Image source={avatarDe(datos.id)} style={[estilos.avatar, esMovil && estilos.fotoMovil]} contentFit="cover" />
          </View>
          <View style={estilos.identidad}>
            <View style={estilos.filaNombre}>
              <Text style={[estilos.nombre, esMovil && estilos.nombreMovil]}>{nombreCompleto}</Text>
              {soloLectura ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Editar los datos del niño"
                  onPress={onEditar}
                  hitSlop={8}
                  style={esMovil && estilos.botonTactil}
                >
                  <Image source={require('../../../assets/kairos/editar.svg')} style={estilos.iconoEditar} contentFit="contain" />
                </Pressable>
              )}
            </View>
            {edad ? <Text style={[estilos.datoGris, esMovil && estilos.datoGrisMovil]}>{edad}</Text> : null}
            <Text style={[estilos.datoGris, esMovil && estilos.datoGrisMovil]}>{`#${datos.identificador}`}</Text>
          </View>
          {onVerMensajes && !soloLectura ? (
            <BotonMensajes sinLeer={mensajesSinLeer} onPress={onVerMensajes} movil={esMovil} />
          ) : null}
        </View>

        <View style={estilos.contacto}>
          <View style={[estilos.fila, esMovil && estilos.filaEnColumna]}>
            <Entrada icono={require('../../../assets/kairos/correo.svg')} tamIcono={20} valor={datos.email} vacio="Correo electrónico" apilada={esMovil} />
            <View style={[estilos.flex, estilos.fila, estilos.telefonos, esMovil && estilos.filaTelefonosMovil]}>
              <Entrada icono={require('../../../assets/kairos/telefono.svg')} tamIcono={24} valor={datos.telefono} vacio="Nº teléfono" apilada={esMovil} />
              <Entrada icono={require('../../../assets/kairos/telefono.svg')} tamIcono={24} valor={datos.telefonoFijo} vacio="Nº teléfono fijo" apilada={esMovil} />
            </View>
          </View>
          <View style={estilos.tutores}>
            <Text style={textos.cuerpoGrande}>Tutores legales</Text>
            <View style={estilos.fila}>
              <Entrada valor={datos.tutor1} vacio="Tutor/a legal" />
              <Entrada valor={datos.tutor2} vacio="Tutor/a legal" />
            </View>
          </View>
        </View>
      </View>

      <View style={estilos.secciones}>
        {/* Progreso */}
        <View style={estilos.seccion}>
          <Text style={textos.tituloSeccion}>Progreso</Text>
          <ResumenIndicadores
            style={[estilos.indicadores, esMovil && estilos.indicadoresMovil]}
            enLista
            indicadores={[
              { valor: ficha.completadas, color: colores.amarillo, titulo: 'Tareas completadas', subtitulo: 'Evidencias recibidas' },
              { valor: ficha.pendientes, color: colores.naranja, titulo: 'Pendientes', subtitulo: 'Por hacer en casa' },
              { valor: ficha.sesionesAtendidas, color: colores.azul, titulo: 'Sesiones atendidas', subtitulo: 'Encuentros realizados' },
            ]}
          />
        </View>

        {/* Necesidades y objetivos */}
        <View style={estilos.seccionCorta}>
          <Text style={textos.tituloSeccion}>Necesidades y objetivos</Text>
          <View style={estilos.entradaAncha}>
            <Text style={datos.necesidadesObjetivos ? textos.cuerpo : estilos.textoVacio}>
              {datos.necesidadesObjetivos ?? 'Sin definir todavía.'}
            </Text>
          </View>
        </View>

        {/* Notas de las sesiones */}
        <View style={estilos.seccion}>
          <CabeceraSeccion titulo="Notas" textoEnlace="Ver todas →" onVerTodos={ficha.notas.length > 0 ? onVerTodasLasNotas : undefined} />
          <View style={[estilos.cajaNotas, esMovil && estilos.cajaNotasMovil]}>
            {ficha.notas.length === 0 ? (
              <Text style={textos.cuerpo}>Todavía no hay notas de sus sesiones.</Text>
            ) : (
              ficha.notas.slice(0, NOTAS_VISIBLES).map((n, i, lista) => <NotaFicha key={n.id} nota={n} conBorde={i < lista.length - 1} />)
            )}
          </View>
        </View>

        {/* Historial de tareas */}
        <View style={estilos.seccionHistorial}>
          <CabeceraSeccion
            titulo="Historial de tareas"
            textoEnlace={historialCompleto ? 'Ver menos' : 'Ver todas →'}
            onVerTodos={ficha.historial.length > TAREAS_VISIBLES ? () => setHistorialCompleto((v) => !v) : undefined}
          />
          <View style={estilos.listaTareas}>
            {tareas.length === 0 ? (
              <Text style={textos.cuerpo}>Todavía no tiene prácticas.</Text>
            ) : (
              tareas.map((t) => {
                const limiteTexto = formatearFechaLimite(t.fechaLimite);
                return (
                  <View key={t.id} style={estilos.tarea} testID="tarea-historial">
                    <View style={estilos.flex}>
                      <Text style={textos.cuerpo}>{t.titulo}</Text>
                      {limiteTexto ? (
                        <Text style={estilos.ayudaAsignar}>{`Límite: ${limiteTexto}`}</Text>
                      ) : null}
                    </View>
                    <Text style={[textos.cuerpo, ESTILO_ESTADO[t.estado]]}>{t.estado}</Text>
                  </View>
                );
              })
            )}
          </View>
          {soloLectura ? null : (
            <BotonPrincipal
              texto={asignarAbierto ? 'Ocultar asignación de práctica' : 'Asignar nueva práctica'}
              onPress={abrirOCerrarAsignar}
              testID="boton-asignar-practica"
            />
          )}

          {/* Desplegable inline de «Asignar nueva práctica»: se sincroniza en vivo con los módulos de abajo */}
          {!soloLectura && asignarAbierto ? (
            <View style={[estilos.panelAsignar, esMovil && estilos.panelAsignarMovil]} testID="panel-asignar-practica">
              <Text style={textos.cuerpoGrande}>Nueva práctica para {datos.nombreNino}</Text>

              <View style={estilos.campoAsignar}>
                <Text style={textos.cuerpoSemibold}>Módulo de la tarea</Text>
                {modulosParaTarea.length === 0 ? (
                  <Text style={textos.cuerpo}>No hay módulos disponibles para asignar.</Text>
                ) : (
                  <View style={estilos.desplegableContenedor}>
                    {(() => {
                      const actual = modulosParaTarea.find((m) => m.id === moduloElegido) ?? modulosParaTarea[0];
                      const colorActual = colorBaseDePatron(patronDeModuloOAzar(actual.id, actual.titulo));
                      return (
                        <>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Seleccionar módulo de la tarea"
                            accessibilityState={{ expanded: menuModuloAbierto }}
                            testID="selector-modulo-ficha"
                            disabled={creandoPractica}
                            style={({ hovered }: any) => [
                              estilos.selectorBoton,
                              hovered && estilos.selectorBotonHover,
                              menuModuloAbierto && estilos.selectorBotonAbierto,
                            ]}
                            onPress={() => {
                              setMenuModuloAbierto((v) => !v);
                              setCalendarioAbierto(false);
                            }}
                          >
                            <View style={[estilos.puntoColorModulo, { backgroundColor: colorActual }]} />
                            <View style={estilos.flex}>
                              <Text style={estilos.selectorTextoPrincipal} numberOfLines={1}>
                                {actual.titulo}
                              </Text>
                            </View>
                            {actual.terapeuta_id ? (
                              <View style={estilos.etiquetaPersonal}>
                                <Text style={estilos.textoEtiquetaPersonal}>Personal</Text>
                              </View>
                            ) : null}
                            <Text style={[estilos.flechaSelector, menuModuloAbierto && estilos.flechaSelectorAbierta]}>
                              ▾
                            </Text>
                          </Pressable>

                          {menuModuloAbierto ? (
                            <View style={estilos.menuDesplegable} testID="lista-modulos-ficha">
                              {modulosParaTarea.map((m) => {
                                const seleccionado = m.id === actual.id;
                                const colorItem = colorBaseDePatron(patronDeModuloOAzar(m.id, m.titulo));
                                const sub = subtituloDeModulo(patronDeModulo(m.titulo), m.objetivo);
                                return (
                                  <Pressable
                                    key={m.id}
                                    accessibilityRole="menuitem"
                                    accessibilityState={{ selected: seleccionado }}
                                    testID={`opcion-modulo-ficha-${m.id}`}
                                    style={({ hovered }: any) => [
                                      estilos.opcionDesplegable,
                                      hovered && estilos.opcionDesplegableHover,
                                      seleccionado && estilos.opcionDesplegableActiva,
                                    ]}
                                    onPress={() => {
                                      setModuloElegido(m.id);
                                      setMenuModuloAbierto(false);
                                    }}
                                  >
                                    <View style={[estilos.puntoColorModulo, { backgroundColor: colorItem }]} />
                                    <View style={estilos.opcionTextos}>
                                      <View style={estilos.opcionFilaTitulo}>
                                        <Text
                                          style={[
                                            estilos.opcionTitulo,
                                            seleccionado && estilos.opcionTituloActivo,
                                          ]}
                                          numberOfLines={1}
                                        >
                                          {m.titulo}
                                        </Text>
                                        {m.terapeuta_id ? (
                                          <View style={estilos.etiquetaPersonal}>
                                            <Text style={estilos.textoEtiquetaPersonal}>Personal</Text>
                                          </View>
                                        ) : null}
                                      </View>
                                      {sub ? (
                                        <Text style={estilos.opcionSubtitulo} numberOfLines={1}>
                                          {sub}
                                        </Text>
                                      ) : null}
                                    </View>
                                    {seleccionado ? <Text style={estilos.marcaSeleccion}>✓</Text> : null}
                                  </Pressable>
                                );
                              })}
                            </View>
                          ) : null}
                        </>
                      );
                    })()}
                  </View>
                )}
                <Text style={estilos.ayudaAsignar} testID="ayuda-modulos-tarea">
                  {modulosAsignados.length > 0
                    ? `Mostrando los ${modulosParaTarea.length} ${modulosParaTarea.length === 1 ? 'módulo asignado' : 'módulos asignados'} a ${datos.nombreNino}. Si cambias los módulos abajo, esta lista se actualiza al instante.`
                    : 'Sin módulos específicos asignados: puedes elegir cualquier módulo común o personalizado.'}
                </Text>
              </View>

              <View style={estilos.campoAsignar}>
                <Text style={textos.cuerpoSemibold}>Fecha límite (opcional)</Text>
                <View style={estilos.filaFechaSelector}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Seleccionar fecha límite (opcional)"
                    accessibilityState={{ expanded: calendarioAbierto }}
                    testID="input-fecha-fin-practica"
                    disabled={creandoPractica}
                    style={({ hovered }: any) => [
                      estilos.selectorBoton,
                      estilos.flex,
                      hovered && estilos.selectorBotonHover,
                      calendarioAbierto && estilos.selectorBotonAbierto,
                    ]}
                    onPress={() => {
                      setCalendarioAbierto((v) => !v);
                      setMenuModuloAbierto(false);
                    }}
                  >
                    <Text style={estilos.iconoCalendario}>📅</Text>
                    <Text
                      style={fechaFin ? estilos.selectorTextoPrincipal : estilos.selectorTextoVacio}
                      numberOfLines={1}
                    >
                      {fechaFin ? formatearFecha(fechaFin) : 'Sin fecha límite (toca para elegir)'}
                    </Text>
                    <Text style={[estilos.flechaSelector, calendarioAbierto && estilos.flechaSelectorAbierta]}>
                      ▾
                    </Text>
                  </Pressable>
                  {fechaFin ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Quitar fecha límite"
                      testID="boton-quitar-fecha-fin"
                      disabled={creandoPractica}
                      style={estilos.botonQuitarFecha}
                      onPress={() => setFechaFin(null)}
                    >
                      <Text style={estilos.textoQuitarFecha}>Quitar</Text>
                    </Pressable>
                  ) : null}
                </View>

                {calendarioAbierto ? (
                  <View style={estilos.cajaCalendario} testID="contenedor-calendario-fecha-limite">
                    <CalendarioMes
                      testID="calendario-fecha-limite"
                      valor={fechaFin}
                      min={minFechaLimite}
                      mesInicial={fechaFin ?? minFechaLimite}
                      onElegir={(fecha) => {
                        setFechaFin(fecha);
                        setCalendarioAbierto(false);
                      }}
                    />
                  </View>
                ) : null}

                <Text style={estilos.ayudaAsignar}>
                  Opcional. Solo puedes elegir días a partir de mañana; si la indicas, la familia recibirá un aviso el último día y no podrá realizarla pasado el plazo.
                </Text>
              </View>

              <CampoTexto
                etiqueta="Instrucciones para la familia (opcional)"
                placeholder="Explica brevemente cómo realizar la práctica en casa..."
                value={instrucciones}
                onChangeText={setInstrucciones}
                multiline
                maxLength={1500}
                editable={!creandoPractica}
                style={estilos.areaInstrucciones}
                testID="input-instrucciones-ficha"
              />

              {avisoPractica ? <Aviso {...avisoPractica} /> : null}

              <View style={estilos.fila}>
                <View style={estilos.flex}>
                  <BotonSecundario
                    texto="Cancelar"
                    onPress={() => {
                      setAsignarAbierto(false);
                      setAvisoPractica(null);
                    }}
                    desactivado={creandoPractica}
                  />
                </View>
                <View style={estilos.flex}>
                  <BotonPrincipal
                    texto={creandoPractica ? 'Asignando…' : 'Asignar tarea'}
                    onPress={confirmarAsignacionPractica}
                    desactivado={creandoPractica || !moduloElegido}
                    testID="boton-confirmar-asignar-practica"
                  />
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {/* Módulos que trabaja: la flecha asigna o quita el módulo */}
        <View style={estilos.seccionCorta}>
          {soloLectura ? null : modulosAsignados.length === 0 ? (
            <Text style={textos.cuerpo}>Aún no tiene módulos asignados, así que puede trabajar todos. Pulsa la flecha de un módulo para asignárselo.</Text>
          ) : null}
          {avisoModulos ? <Text style={[textos.cuerpo, estilos.textoError]}>{avisoModulos}</Text> : null}
          <ScrollView horizontal contentContainerStyle={estilos.carrusel} testID="carrusel-modulos">
            {modulos.map((m) => (
              <TarjetaModulo
                key={m.id}
                modulo={m}
                asignado={modulosAsignados.includes(m.id)}
                cambiando={moduloCambiando === m.id}
                soloLectura={!!soloLectura}
                onPress={() => onCambiarModulo(m.id, !modulosAsignados.includes(m.id))}
              />
            ))}
          </ScrollView>
        </View>
      </View>
    </View>
  );
};

const ESTILO_ESTADO: Record<EstadoHistorial, object> = {
  Pendiente: {},
  'Por revisar': {},
  Completada: { color: colores.verdeOscuro },
  Vencida: { color: colores.rojo },
};

// Botón «Mensajes»: borde verde, o naranja si hay mensajes sin leer.
// Al pasar el ratón por encima (web) se invierten los colores: fondo del color del borde y texto blanco.
const BotonMensajes = ({ sinLeer, onPress, movil = false }: { sinLeer: number; onPress: () => void; movil?: boolean }) => {
  const [encima, setEncima] = useState(false);
  const hayNuevos = sinLeer > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hayNuevos ? `Mensajes con la familia, ${sinLeer} nuevos` : 'Mensajes con la familia'}
      testID="boton-mensajes-paciente"
      onHoverIn={() => setEncima(true)}
      onHoverOut={() => setEncima(false)}
      style={[
        estilos.botonMensajes,
        movil && estilos.botonMensajesMovil,
        hayNuevos && estilos.botonMensajesNuevos,
        encima && { backgroundColor: hayNuevos ? colores.naranja : colores.verde },
      ]}
      onPress={onPress}
    >
      <Text style={[textos.cuerpoSemibold, encima && estilos.textoBlanco]}>Mensajes</Text>
      <MensajesNuevos cantidad={sinLeer} testID="mensajes-ficha" invertido={encima} />
    </Pressable>
  );
};

// Campo de solo lectura con icono (estilo «Entrada» de Figma); si no hay dato, el texto va en gris
// «apilada»: la casilla ocupa su propia fila (móvil); si no, reparte el ancho con las de su fila
const Entrada = ({
  icono,
  tamIcono = 20,
  valor,
  vacio,
  apilada = false,
}: {
  icono?: ImageSource;
  tamIcono?: number;
  valor: string | null;
  vacio: string;
  apilada?: boolean;
}) => (
  <View style={[estilos.entrada, apilada ? estilos.entradaApilada : estilos.flex]}>
    {icono ? <Image source={icono} style={{ width: tamIcono, height: tamIcono }} contentFit="contain" /> : null}
    <Text style={[textos.cuerpo, !valor && estilos.textoVacio, estilos.flex]} numberOfLines={1}>
      {valor ?? vacio}
    </Text>
  </View>
);

const NotaFicha = ({ nota, conBorde }: { nota: NotaDelPaciente; conBorde: boolean }) => (
  <View style={[estilos.nota, conBorde && estilos.notaConBorde]} testID="nota-ficha">
    <Text style={textos.cuerpoGrande}>{fechaDeNota(nota.fechaSesion)}</Text>
    <Text style={textos.cuerpo}>{nota.texto}</Text>
  </View>
);

const FLECHA_VERDE: ImageSource = require('../../../assets/kairos/flecha-modulo.svg');
const FLECHA_NEGRA: ImageSource = require('../../../assets/kairos/flecha-modulo-hover.svg');
// Lo que baja la tarjeta interior para dejar ver el patrón (el mismo que en «Mis módulos» de la familia)
const ALTURA_PATRON_HOVER = 58;

// Tarjeta de módulo con la misma animación que «Mis módulos» de la familia: al pasar el ratón la tarjeta baja,
// el patrón del módulo emerge por arriba y la flecha pasa a negra. En el móvil, sin ratón, el patrón se ve siempre.
const TarjetaModulo = ({
  modulo,
  asignado,
  cambiando,
  soloLectura,
  onPress,
}: {
  modulo: ModuloResumen;
  asignado: boolean;
  cambiando: boolean;
  soloLectura: boolean;
  onPress: () => void;
}) => {
  const esMovil = useEsMovil();
  const [encima, setEncima] = useState(false);
  const animHover = useRef(new Animated.Value(esMovil ? 1 : 0)).current;
  const patron = useMemo(() => patronDeModuloOAzar(modulo.id, modulo.titulo), [modulo.id, modulo.titulo]);

  const primerRenderRef = useRef(true);
  useEffect(() => {
    if (esMovil) {
      animHover.setValue(1);
      return;
    }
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
  }, [encima, esMovil, animHover]);

  const desplazamientoSuperior = animHover.interpolate({ inputRange: [0, 1], outputRange: [0, ALTURA_PATRON_HOVER] });
  const escalaPatron = animHover.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] });
  const fondo = asignado ? estilos.moduloAsignado : null;

  return (
    // Solo detecta el ratón: el único botón es la flecha (así no hay un botón dentro de otro)
    <Pressable
      focusable={false}
      onHoverIn={() => setEncima(true)}
      onHoverOut={() => setEncima(false)}
      style={[estilos.modulo, fondo]}
      testID="tarjeta-modulo"
    >
      <Animated.View pointerEvents="none" style={[estilos.capaPatronModulo, { opacity: animHover, transform: [{ scale: escalaPatron }] }]}>
        <Image source={PATRONES_VECTOR[patron]} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>

      <Animated.View style={[estilos.contenidoModulo, fondo, { top: desplazamientoSuperior }]}>
        <View style={estilos.cabeceraModulo}>
          <Text style={textos.tituloSeccion} numberOfLines={2}>{modulo.titulo}</Text>
          {asignado ? <Text style={textos.cuerpoSemibold}>Asignado</Text> : null}
        </View>
        <View style={estilos.pieModulo}>
          <Text style={estilos.subtituloModulo} numberOfLines={3}>
            {subtituloDeModulo(patronDeModulo(modulo.titulo), modulo.objetivo)}
          </Text>
          {soloLectura ? null : cambiando ? (
            <ActivityIndicator color={colores.verde} style={estilos.flechaModulo} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={asignado ? `Quitar el módulo «${modulo.titulo}»` : `Asignar el módulo «${modulo.titulo}»`}
              onPress={onPress}
            >
              <Image source={encima ? FLECHA_NEGRA : FLECHA_VERDE} style={estilos.flechaModulo} contentFit="contain" />
            </Pressable>
          )}
        </View>
      </Animated.View>
    </Pressable>
  );
};

const estilos = StyleSheet.create({
  flex: { flex: 1 },
  fila: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  ficha: { flex: 1, gap: 56, paddingHorizontal: 24, paddingVertical: 40, borderRadius: 24, backgroundColor: colores.blanco },
  datos: { gap: 32 },
  avisoArchivado: { gap: 4, padding: 16, borderRadius: 12, backgroundColor: colores.amarilloSuave },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 32, minHeight: 161 },
  // Sin fondo: el avatar ya trae sus esquinas redondeadas (con fondo, asomaba por las esquinas)
  foto: { width: 161, height: 161 },
  avatar: { width: 161, height: 161 },
  identidad: { flex: 1, gap: 8 },
  filaNombre: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  nombre: { flex: 1, fontFamily: fuentes.bold, fontSize: 32, color: colores.texto },
  iconoEditar: { width: 32, height: 32 },
  botonMensajes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colores.verde,
    backgroundColor: colores.blanco,
  },
  textoBlanco: { color: colores.blanco },
  botonMensajesNuevos: { borderColor: colores.naranja, borderWidth: 2 },
  datoGris: { fontFamily: fuentes.bold, fontSize: 20, color: colores.gris },
  // Móvil (UT 1797): una columna, foto más pequeña y zonas táctiles de 44 px
  fichaMovil: { gap: 40, paddingHorizontal: 16, paddingVertical: 24 },
  cabeceraMovil: { flexWrap: 'wrap', gap: 16, minHeight: 80 },
  fotoMovil: { width: 80, height: 80 },
  nombreMovil: { fontSize: 24 },
  datoGrisMovil: { fontSize: 16 },
  botonTactil: { width: ZONA_TACTIL_MINIMA, height: ZONA_TACTIL_MINIMA, alignItems: 'center', justifyContent: 'center' },
  botonMensajesMovil: { width: '100%', justifyContent: 'center' },
  filaEnColumna: { flexDirection: 'column', alignItems: 'stretch' },
  filaTelefonosMovil: { flex: 0, alignSelf: 'stretch', flexDirection: 'column', alignItems: 'stretch' },
  indicadoresMovil: { height: 'auto' },
  cajaNotasMovil: { padding: 16 },
  panelAsignarMovil: { padding: 16 },
  contacto: { gap: 12 },
  telefonos: { gap: 10 },
  tutores: { gap: 8 },
  entrada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
  },
  entradaApilada: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  entradaAncha: { padding: 14, borderRadius: 8, borderWidth: 1, borderColor: colores.gris, backgroundColor: colores.blanco },
  textoVacio: { ...textos.cuerpo, color: colores.gris },
  textoError: { color: colores.naranja },
  secciones: { gap: 48 },
  seccion: { gap: 24 },
  seccionCorta: { gap: 12 },
  seccionHistorial: { gap: 32 },
  indicadores: { height: 157, backgroundColor: colores.fondo },
  cajaNotas: { gap: 12, padding: 24, borderRadius: 16, backgroundColor: colores.fondo },
  nota: { gap: 12, paddingVertical: 8 },
  notaConBorde: { borderBottomWidth: 1, borderBottomColor: colores.gris, paddingBottom: 24 },
  listaTareas: { gap: 16 },
  tarea: { flexDirection: 'row', gap: 16, minHeight: 38, borderBottomWidth: 1, borderBottomColor: colores.bordeCabecera },
  panelAsignar: {
    gap: 16,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colores.fondo,
    borderWidth: 1,
    borderColor: colores.bordeCabecera,
  },
  campoAsignar: { gap: 8 },
  desplegableContenedor: { gap: 6 },
  selectorBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
  },
  selectorBotonHover: {
    borderColor: colores.textoSecundario,
  },
  selectorBotonAbierto: {
    borderColor: colores.verde,
    borderWidth: 1.5,
  },
  puntoColorModulo: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  selectorTextoPrincipal: {
    fontFamily: fuentes.semibold,
    fontSize: 14,
    color: colores.texto,
    flex: 1,
  },
  selectorTextoVacio: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.grisOscuro,
    flex: 1,
  },
  filaFechaSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconoCalendario: {
    fontSize: 16,
  },
  botonQuitarFecha: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoQuitarFecha: {
    fontFamily: fuentes.semibold,
    fontSize: 13,
    color: colores.rojo,
  },
  cajaCalendario: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE2E0',
    backgroundColor: colores.blanco,
    padding: 8,
    shadowColor: '#172D26',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  etiquetaPersonal: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#EBF8F4',
  },
  textoEtiquetaPersonal: {
    fontFamily: fuentes.semibold,
    fontSize: 11,
    color: colores.verdeOscuro,
  },
  flechaSelector: {
    fontSize: 18,
    color: colores.textoSecundario,
    lineHeight: 20,
  },
  flechaSelectorAbierta: {
    color: colores.verde,
    transform: [{ rotate: '180deg' }],
  },
  menuDesplegable: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE2E0',
    backgroundColor: colores.blanco,
    padding: 6,
    gap: 4,
    shadowColor: '#172D26',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  opcionDesplegable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  opcionDesplegableHover: {
    backgroundColor: colores.fondo,
  },
  opcionDesplegableActiva: {
    backgroundColor: '#EBF8F4',
  },
  opcionTextos: {
    flex: 1,
    gap: 2,
  },
  opcionFilaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  opcionTitulo: {
    fontFamily: fuentes.regular,
    fontSize: 14,
    color: colores.texto,
  },
  opcionTituloActivo: {
    fontFamily: fuentes.semibold,
    color: colores.verdeOscuro,
  },
  opcionSubtitulo: {
    fontFamily: fuentes.regular,
    fontSize: 12,
    color: colores.grisOscuro,
  },
  marcaSeleccion: {
    fontFamily: fuentes.bold,
    fontSize: 15,
    color: colores.verde,
  },
  ayudaAsignar: { ...textos.micro, color: colores.textoSecundario },
  areaInstrucciones: { minHeight: 84, textAlignVertical: 'top' },
  carrusel: { gap: 16, paddingBottom: 12 },
  modulo: { width: 306, height: 246, borderRadius: 24, overflow: 'hidden', backgroundColor: colores.fondo },
  moduloAsignado: { backgroundColor: colores.amarilloSuave },
  capaPatronModulo: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  contenidoModulo: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 24,
    borderRadius: 24,
    justifyContent: 'space-between',
    backgroundColor: colores.fondo,
  },
  cabeceraModulo: { gap: 8 },
  pieModulo: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  subtituloModulo: { ...textos.cuerpo, color: colores.negro, width: 169 },
  flechaModulo: { width: 44, height: 44 },
});
