import { useEffect, useState } from 'react';
import {
  ConteoNoLeidos,
  obtenerNoLeidosDeLaFamilia,
  obtenerNoLeidosDeLaTerapeuta,
  suscribirseANoLeidos,
} from '../services/mensajesService';

// UT 1139 · Mensajes sin leer de la familia (id = paciente) o de la terapeuta (id = terapeuta).
// Se recalcula solo cuando llega un mensaje nuevo o se lee una conversación, sin recargar la pantalla.
export const useMensajesNoLeidos = (rol: 'familia' | 'terapeuta', id: string | null | undefined) => {
  const [porConversacion, setPorConversacion] = useState<ConteoNoLeidos>({});

  useEffect(() => {
    if (!id) {
      setPorConversacion({});
      return;
    }
    let activo = true;
    const cargar = () => {
      const consulta = rol === 'familia' ? obtenerNoLeidosDeLaFamilia(id) : obtenerNoLeidosDeLaTerapeuta(id);
      consulta
        .then((conteo) => activo && setPorConversacion(conteo))
        // Un fallo al contar no debe romper la pantalla: simplemente no se muestran indicadores
        .catch(() => undefined);
    };
    cargar();
    const dejarDeEscuchar = suscribirseANoLeidos(rol === 'familia' ? 'paciente_id' : 'terapeuta_id', id, cargar);
    return () => {
      activo = false;
      dejarDeEscuchar();
    };
  }, [rol, id]);

  const total = Object.values(porConversacion).reduce((suma, n) => suma + n, 0);
  return { porConversacion, total };
};
