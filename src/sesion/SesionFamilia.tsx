import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { obtenerTodosLosPacientes } from '../services/tareasService';
import { USUARIOS_DEMO, elegirPorDefecto } from './usuariosDemo';

// «Login» simulado de la familia (el mismo selector «¿Qué familia eres?» de siempre), compartido entre
// las pestañas de la nueva interfaz (Inicio, Mis tareas, Mi terapeuta). Se sustituirá por el login real.
export interface PacienteSimulado {
  id: string;
  nombre_nino: string;
  nombre_familia: string;
  apellidos?: string | null;
}

interface ValorSesionFamilia {
  pacientes: PacienteSimulado[];
  pacienteActual: string | null;
  pacienteSeleccionado: PacienteSimulado | null;
  cargando: boolean;
  elegirPaciente: (id: string) => void;
  recargarPacientes: () => Promise<void>;
}

const SesionFamiliaContext = createContext<ValorSesionFamilia | null>(null);

export const SesionFamiliaProvider = ({ children }: { children: React.ReactNode }) => {
  const [pacientes, setPacientes] = useState<PacienteSimulado[]>([]);
  const [pacienteActual, setPacienteActual] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const recargarPacientes = useCallback(async () => {
    try {
      const datos = (await obtenerTodosLosPacientes()) as PacienteSimulado[] | null;
      const lista = datos ?? [];
      setPacientes(lista);
      setPacienteActual((actual) => {
        if (actual && lista.some((p) => p.id === actual)) return actual;
        // Por defecto, la familia del falso login (src/sesion/usuariosDemo.ts)
        return elegirPorDefecto(lista, USUARIOS_DEMO.familia);
      });
    } catch {
      // Si falla la carga inicial, dejamos la lista vacía sin bloquear la navegación
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargarPacientes();
  }, [recargarPacientes]);

  const pacienteSeleccionado = pacientes.find((p) => p.id === pacienteActual) ?? null;

  return (
    <SesionFamiliaContext.Provider
      value={{
        pacientes,
        pacienteActual,
        pacienteSeleccionado,
        cargando,
        elegirPaciente: setPacienteActual,
        recargarPacientes,
      }}
    >
      {children}
    </SesionFamiliaContext.Provider>
  );
};

// Hook opcional: funciona dentro de SesionFamiliaProvider y devuelve null en tests aislados sin provider.
export const useSesionFamiliaOpcional = (): ValorSesionFamilia | null => useContext(SesionFamiliaContext);

export const useSesionFamilia = (): ValorSesionFamilia => {
  const valor = useContext(SesionFamiliaContext);
  if (!valor) throw new Error('useSesionFamilia debe usarse dentro de SesionFamiliaProvider');
  return valor;
};
