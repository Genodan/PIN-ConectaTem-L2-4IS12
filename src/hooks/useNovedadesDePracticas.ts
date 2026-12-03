import { useEffect, useState } from 'react';
import {
  contarEntregasNuevasDeLaTerapeuta,
  contarNovedadesDeLaFamilia,
  suscribirseANovedades,
} from '../services/novedadesService';

// UT 1139 · Cuántas novedades hay en las prácticas: tareas y feedbacks sin ver (familia, id = paciente) o
// entregas sin abrir (terapeuta, id = terapeuta). Se recalcula solo cuando cambia una práctica.
export const useNovedadesDePracticas = (rol: 'familia' | 'terapeuta', id: string | null | undefined) => {
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (!id) {
      setTotal(0);
      return;
    }
    let activo = true;
    const cargar = () => {
      const consulta = rol === 'familia' ? contarNovedadesDeLaFamilia(id) : contarEntregasNuevasDeLaTerapeuta(id);
      consulta
        .then((n) => activo && setTotal(n))
        // Un fallo al contar no debe romper la pantalla: simplemente no se muestran indicadores
        .catch(() => undefined);
    };
    cargar();
    const dejarDeEscuchar = suscribirseANovedades(rol === 'familia' ? 'paciente_id' : 'terapeuta_id', id, cargar);
    return () => {
      activo = false;
      dejarDeEscuchar();
    };
  }, [rol, id]);

  return { total };
};
