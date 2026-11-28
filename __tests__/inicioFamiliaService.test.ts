import {
  TODOS_LOS_PATRONES,
  construirResumenInicioFamilia,
  conteoActividadPorDia,
  fechaCortaTarea,
  modulosConTareasDelPaciente,
  patronDeModuloOAzar,
  pendientesEnOrdenDeLlegada,
} from '../src/services/inicioFamiliaService';
import { PracticaFamilia } from '../src/services/panelFamiliaService';

const crearPractica = (
  id: string,
  estado: string,
  fechaAsignacion: string | null,
  moduloId: string,
  tituloModulo: string,
  fechaEnvio: string | null = null,
  insignia: string | null = null,
): PracticaFamilia => ({
  id,
  estado,
  fecha_asignacion: fechaAsignacion,
  fecha_envio: fechaEnvio,
  modulos: {
    id: moduloId,
    titulo: tituloModulo,
    objetivo: `Objetivo de ${tituloModulo}`,
    video_guia_url: null,
    ideas_materiales: null,
  },
  feedback: insignia
    ? {
        id: `fb-${id}`,
        audio_url: null,
        enviado_en: fechaEnvio,
        fecha_evaluacion: fechaEnvio,
        insignia,
        transcripcion: null,
        resumen_estructurado: null,
        resumen_aprobado: true,
        resumen_escrito: null,
      }
    : null,
});

describe('inicioFamiliaService', () => {
  describe('patronDeModuloOAzar', () => {
    it('devuelve el patrón exacto para los módulos del catálogo oficial', () => {
      expect(patronDeModuloOAzar('m1', 'Intención comunicativa')).toBe('intencion-comunicativa');
      expect(patronDeModuloOAzar('m2', 'El reloj de la calma')).toBe('reloj-de-la-calma');
      expect(patronDeModuloOAzar('m3', 'El espejo')).toBe('el-espejo');
      expect(patronDeModuloOAzar('m4', 'Manos a la obra')).toBe('manos-a-la-obra');
      expect(patronDeModuloOAzar('m5', 'Mis primeras palabras')).toBe('mis-primeras-palabras');
    });

    it('para un módulo personalizado devuelve uno de los 5 patrones de forma estable', () => {
      const p1 = patronDeModuloOAzar('custom-abc-123', 'Juego de burbujas');
      const p2 = patronDeModuloOAzar('custom-abc-123', 'Juego de burbujas');
      expect(TODOS_LOS_PATRONES).toContain(p1);
      expect(p1).toBe(p2);
    });
  });

  describe('pendientesEnOrdenDeLlegada', () => {
    it('ordena solo las tareas pendientes de la más antigua a la más reciente y deja sin fecha al final', () => {
      const practicas: PracticaFamilia[] = [
        crearPractica('p-reciente', 'pendientes', '2026-11-12T10:00:00Z', 'm1', 'El espejo'),
        crearPractica('p-hecha', 'completada', '2026-11-01T10:00:00Z', 'm1', 'El espejo', '2026-11-02T10:00:00Z'),
        crearPractica('p-sin-fecha', 'pendientes', null, 'm2', 'Manos a la obra'),
        crearPractica('p-antigua', 'pendientes', '2026-11-05T09:00:00Z', 'm3', 'El reloj de la calma'),
        crearPractica('p-media', 'pendientes', '2026-11-09T17:00:00Z', 'm4', 'Intención comunicativa'),
      ];

      const ordenadas = pendientesEnOrdenDeLlegada(practicas);
      expect(ordenadas.map((p) => p.id)).toEqual(['p-antigua', 'p-media', 'p-reciente', 'p-sin-fecha']);
    });
  });

  describe('modulosConTareasDelPaciente', () => {
    it('devuelve únicamente los módulos únicos de los que el paciente tiene o ha tenido tareas', () => {
      const practicas: PracticaFamilia[] = [
        crearPractica('t1', 'pendientes', '2026-11-10T10:00:00Z', 'm1', 'El reloj de la calma'),
        crearPractica('t2', 'completada', '2026-11-08T10:00:00Z', 'm1', 'El reloj de la calma', '2026-11-09T10:00:00Z'),
        crearPractica('t3', 'evaluada', '2026-11-05T10:00:00Z', 'm2', 'El espejo', '2026-11-06T10:00:00Z'),
        crearPractica('t4', 'pendientes', '2026-11-11T10:00:00Z', 'm-custom', 'Bloques sensoriales'),
      ];

      const modulos = modulosConTareasDelPaciente(practicas);
      expect(modulos.map((m) => m.id)).toEqual(['m1', 'm2', 'm-custom']);
    });
  });

  describe('construirResumenInicioFamilia', () => {
    it('calcula completadas, pendientes, logros y destaca la tarea pendiente más antigua', () => {
      const practicas: PracticaFamilia[] = [
        crearPractica('t1', 'completada', '2026-11-02T10:00:00Z', 'm1', 'El reloj de la calma', '2026-11-03T10:00:00Z'),
        crearPractica('t2', 'evaluada', '2026-11-04T10:00:00Z', 'm2', 'El espejo', '2026-11-05T10:00:00Z', '⭐ Gran esfuerzo'),
        crearPractica('t3', 'pendientes', '2026-11-10T10:00:00Z', 'm3', 'Manos a la obra'),
        crearPractica('t4', 'pendientes', '2026-11-08T09:00:00Z', 'm1', 'El reloj de la calma'),
      ];

      const resumen = construirResumenInicioFamilia(practicas);
      expect(resumen.completadas).toBe(2);
      expect(resumen.pendientes).toBe(2);
      // 1 insignia automática («Primer paso») + 1 insignia del feedback evaluado
      expect(resumen.logros).toBe(2);
      expect(resumen.destacada?.id).toBe('t4');
      expect(resumen.modulos).toHaveLength(3);
    });
  });

  describe('conteoActividadPorDia y fechaCortaTarea', () => {
    it('cuenta correctamente las actividades por fecha y formatea fechas relativas', () => {
      const hoy = new Date(2026, 10, 10, 12, 0, 0);
      const hoyIso = new Date(2026, 10, 10, 17, 0, 0).toISOString();
      const ayerIso = new Date(2026, 10, 9, 9, 30, 0).toISOString();

      expect(fechaCortaTarea(hoyIso, hoy)).toBe('Hoy, 17:00h');
      expect(fechaCortaTarea(ayerIso, hoy)).toBe('Ayer, 09:30h');
      expect(fechaCortaTarea(null, hoy)).toBe('Sin fecha');

      const mapa = conteoActividadPorDia([
        crearPractica('t1', 'pendientes', hoyIso, 'm1', 'El espejo'),
        crearPractica('t2', 'completada', hoyIso, 'm2', 'El reloj de la calma', hoyIso),
      ]);
      expect(mapa.get('2026-11-10')).toBe(2);
    });
  });
});
