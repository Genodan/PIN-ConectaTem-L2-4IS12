import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  INICIALES_DIAS,
  NOMBRES_MESES,
  aTextoISO,
  diaDeshabilitado,
  formatearFecha,
  inicioDelDia,
  mismoDia,
  semanasDelMes,
  textoLargoDeFecha,
} from '../services/calendarioService';
import { colores, fuentes, textos } from '../tema/kairos';
import { useEsMovil } from '../hooks/useEsMovil';

// UT 1585 · Elegir las fechas del periodo con un calendario.
// Solo ofrece días reales, y desactiva los que quedan fuera de [min, max].

interface CampoFechaProps {
  etiqueta: string;
  testID: string;
  valor: Date | null;
  abierto: boolean;
  onPress: () => void;
}

/** Botón con aspecto de campo: muestra la fecha elegida como dd/mm/aaaa. */
export function CampoFecha({ etiqueta, testID, valor, abierto, onPress }: CampoFechaProps) {
  return (
    <View style={styles.columnaFecha}>
      <Text style={styles.labelFecha}>{etiqueta}</Text>
      <TouchableOpacity
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta} ${valor ? textoLargoDeFecha(valor) : 'sin elegir'}`}
        accessibilityState={{ expanded: abierto }}
        style={[styles.campo, abierto && styles.campoAbierto]}
        onPress={onPress}
      >
        <Text style={valor ? styles.textoCampo : styles.textoCampoVacio}>
          {valor ? formatearFecha(valor) : 'dd/mm/aaaa'}
        </Text>
        <Text style={[styles.iconoCampo, abierto && styles.iconoGirado]}>▾</Text>
      </TouchableOpacity>
    </View>
  );
}

/** Punto de color bajo el número de un día (UT 1404). `id` distingue el tipo de marca. */
export interface MarcaDia {
  id: string;
  color: string;
}

interface CalendarioMesProps {
  /** Día elegido (se pinta con relleno azul). */
  valor: Date | null;
  /** Otro día de referencia, por ejemplo el «Desde» cuando se elige el «Hasta» (azul claro). */
  marcado?: Date | null;
  /** Días anteriores a este no se pueden elegir. */
  min?: Date | null;
  /** Días posteriores a este no se pueden elegir. */
  max?: Date | null;
  /** Mes que se enseña al abrir. Por defecto: el del día elegido, o el de `max`, o el de hoy. */
  mesInicial?: Date;
  /** Marcas por día (clave `aaaa-mm-dd`): puntos de color bajo el número. */
  marcas?: Record<string, MarcaDia[]>;
  onElegir: (fecha: Date) => void;
  testID?: string;
}

export function CalendarioMes({
  valor,
  marcado = null,
  min = null,
  max = null,
  mesInicial,
  marcas,
  onElegir,
  testID = 'calendario',
}: CalendarioMesProps) {
  const esMovil = useEsMovil();
  const base = mesInicial ?? valor ?? max ?? new Date();
  const [vista, setVista] = useState({ anio: base.getFullYear(), mes: base.getMonth() });

  const hoy = inicioDelDia(new Date());
  const ultimoDiaMesAnterior = new Date(vista.anio, vista.mes, 0);
  const primerDiaMesSiguiente = new Date(vista.anio, vista.mes + 1, 1);
  const anteriorDeshabilitado = !!min && ultimoDiaMesAnterior.getTime() < inicioDelDia(min).getTime();
  const siguienteDeshabilitado = !!max && primerDiaMesSiguiente.getTime() > inicioDelDia(max).getTime();

  const irAMes = (cambio: number) =>
    setVista((v) => {
      const f = new Date(v.anio, v.mes + cambio, 1);
      return { anio: f.getFullYear(), mes: f.getMonth() };
    });

  return (
    <View style={styles.calendario} testID={testID}>
      <View style={styles.cabeceraMes}>
        <Text testID="calendario-mes" style={styles.tituloMes}>
          {`${NOMBRES_MESES[vista.mes].charAt(0).toUpperCase()}${NOMBRES_MESES[vista.mes].slice(1)} ${vista.anio}`}
        </Text>
        <TouchableOpacity
          testID="mes-anterior"
          accessibilityRole="button"
          accessibilityLabel="Mes anterior"
          disabled={anteriorDeshabilitado}
          onPress={() => irAMes(-1)}
          hitSlop={8}
          style={[styles.flechaMes, esMovil && styles.flechaMesMovil, anteriorDeshabilitado && styles.flechaDeshabilitada]}
        >
          <Text style={styles.textoFlecha}>‹</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="mes-siguiente"
          accessibilityRole="button"
          accessibilityLabel="Mes siguiente"
          disabled={siguienteDeshabilitado}
          onPress={() => irAMes(1)}
          hitSlop={8}
          style={[styles.flechaMes, esMovil && styles.flechaMesMovil, siguienteDeshabilitado && styles.flechaDeshabilitada]}
        >
          <Text style={styles.textoFlecha}>›</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.fila}>
        {INICIALES_DIAS.map((inicial) => (
          <Text key={inicial} style={styles.inicialDia}>
            {inicial}
          </Text>
        ))}
      </View>

      {semanasDelMes(vista.anio, vista.mes).map((semana, i) => (
        <View key={i} style={styles.fila}>
          {semana.map((dia, j) => {
            if (dia === null) return <View key={j} style={styles.celda} />;

            const fecha = new Date(vista.anio, vista.mes, dia);
            const deshabilitado = diaDeshabilitado(fecha, min, max);
            const elegido = mismoDia(fecha, valor);
            const referencia = !elegido && mismoDia(fecha, marcado);
            const claveDia = aTextoISO(fecha);
            const marcasDelDia = marcas?.[claveDia] ?? [];
            return (
              <TouchableOpacity
                key={j}
                testID={`dia-${claveDia}`}
                accessibilityRole="button"
                accessibilityLabel={textoLargoDeFecha(fecha)}
                accessibilityState={{ disabled: deshabilitado, selected: elegido }}
                disabled={deshabilitado}
                onPress={() => onElegir(fecha)}
                style={[
                  styles.celda,
                  referencia && styles.celdaReferencia,
                  mismoDia(fecha, hoy) && styles.celdaHoy,
                  elegido && styles.celdaElegida,
                ]}
              >
                <Text
                  style={[
                    styles.textoDia,
                    referencia && styles.textoReferencia,
                    elegido && styles.textoElegido,
                    deshabilitado && styles.textoDeshabilitado,
                  ]}
                >
                  {dia}
                </Text>
                {marcasDelDia.length > 0 && (
                  <View style={styles.marcas} pointerEvents="none">
                    {marcasDelDia.map((marca) => (
                      <View
                        key={marca.id}
                        testID={`marca-${claveDia}-${marca.id}`}
                        style={[
                          styles.marca,
                          elegido
                            ? [styles.marcaSobreElegido, { backgroundColor: colores.blanco, borderColor: marca.color }]
                            : { backgroundColor: marca.color },
                        ]}
                      />
                    ))}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// Estilo KAIRÓS: el mismo calendario que el del inicio de la familia (tarjeta blanca, día elegido en amarillo)
const styles = StyleSheet.create({
  columnaFecha: { flex: 1, gap: 8 },
  labelFecha: { ...textos.cuerpoSemibold },
  campo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colores.gris,
    backgroundColor: colores.blanco,
  },
  campoAbierto: { borderColor: colores.verde, borderWidth: 2, paddingHorizontal: 13 },
  textoCampo: { ...textos.cuerpo },
  textoCampoVacio: { ...textos.cuerpo, color: colores.grisOscuro },
  iconoCampo: { ...textos.cuerpo, fontSize: 16 },
  iconoGirado: { transform: [{ rotate: '180deg' }] },
  calendario: {
    // En una ventana ancha (web) las celdas se estiraban demasiado: se limita el ancho y se centra
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 20,
    borderRadius: 28,
    backgroundColor: colores.blanco,
  },
  cabeceraMes: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  tituloMes: { ...textos.tituloSeccion, flex: 1, fontSize: 17, lineHeight: 24 },
  flechaMes: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.fondo,
  },
  flechaMesMovil: { width: 44, height: 44 },
  flechaDeshabilitada: { opacity: 0.35 },
  textoFlecha: { fontFamily: fuentes.bold, fontSize: 18, lineHeight: 20, color: colores.texto },
  fila: { flexDirection: 'row', gap: 4 },
  inicialDia: { ...textos.micro, flex: 1, textAlign: 'center', color: colores.diaSemana, paddingVertical: 4 },
  celda: {
    flex: 1,
    height: 44, // zona táctil de 44 px (UT 1797)
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  celdaReferencia: { backgroundColor: colores.amarilloSuave },
  celdaHoy: { borderWidth: 1, borderColor: colores.amarillo },
  celdaElegida: { backgroundColor: colores.amarillo },
  textoDia: { ...textos.cuerpo, color: colores.texto },
  textoReferencia: { fontFamily: fuentes.semibold },
  textoElegido: { fontFamily: fuentes.bold },
  textoDeshabilitado: { color: colores.gris },
  marcas: { position: 'absolute', bottom: 4, flexDirection: 'row', gap: 3 },
  marca: { width: 6, height: 6, borderRadius: 3 },
  // En el día elegido (fondo amarillo) el punto es blanco con el borde del color de su tipo: así se distingue
  marcaSobreElegido: { width: 8, height: 8, borderRadius: 4, borderWidth: 2 },
});
