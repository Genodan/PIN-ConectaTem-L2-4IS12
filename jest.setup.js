// El indicador de mensajes sin leer (UT 1139) consulta la base de datos: en las pruebas de las demás
// pantallas se sustituye por «sin mensajes». Las pruebas del propio indicador usan el módulo real.
jest.mock('./src/hooks/useMensajesNoLeidos', () => ({
  useMensajesNoLeidos: () => ({ porConversacion: {}, total: 0 }),
}));

// Lo mismo para las novedades de tareas y feedbacks (UT 1139)
jest.mock('./src/hooks/useNovedadesDePracticas', () => ({
  useNovedadesDePracticas: () => ({ total: 0 }),
}));
