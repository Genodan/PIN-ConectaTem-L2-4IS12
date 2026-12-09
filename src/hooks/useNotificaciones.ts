import { useEffect, useState } from 'react';
import {
  Notificacion,
  obtenerNotificacionesDeLaFamilia,
  obtenerNotificacionesDeLaTerapeuta,
} from '../services/notificacionesService';
import { suscribirseANoLeidos } from '../services/mensajesService';
import { suscribirseANovedades } from '../services/novedadesService';

// UT 1139 · Notificaciones de la campana de la cabecera: familia (id = paciente) o terapeuta (id = terapeuta).
// Se recalculan solas cuando llega un mensaje o cambia una práctica, y desaparecen al revisarlas.
export const useNotificaciones = (rol: 'familia' | 'terapeuta', id: string | null | undefined) => {
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);

  useEffect(() => {
    if (!id) {
      setNotificaciones([]);
      return;
    }
    let activo = true;
    const cargar = () => {
      const consulta = rol === 'familia' ? obtenerNotificacionesDeLaFamilia(id) : obtenerNotificacionesDeLaTerapeuta(id);
      consulta
        .then((lista) => activo && setNotificaciones(lista))
        // Un fallo al cargar no debe romper la cabecera: simplemente no se muestran notificaciones
        .catch(() => undefined);
    };
    cargar();
    const columna = rol === 'familia' ? 'paciente_id' : 'terapeuta_id';
    const dejarDeEscucharMensajes = suscribirseANoLeidos(columna, id, cargar);
    const dejarDeEscucharPracticas = suscribirseANovedades(columna, id, cargar);
    return () => {
      activo = false;
      dejarDeEscucharMensajes();
      dejarDeEscucharPracticas();
    };
  }, [rol, id]);

  return { notificaciones, total: notificaciones.length };
};
