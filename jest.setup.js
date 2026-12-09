// El indicador de mensajes sin leer (UT 1139) consulta la base de datos: en las pruebas de las demás
// pantallas se sustituye por «sin mensajes». Las pruebas del propio indicador usan el módulo real.
jest.mock('./src/hooks/useMensajesNoLeidos', () => ({
  useMensajesNoLeidos: () => ({ porConversacion: {}, total: 0 }),
}));

// Lo mismo para las novedades de tareas y feedbacks (UT 1139)
jest.mock('./src/hooks/useNovedadesDePracticas', () => ({
  useNovedadesDePracticas: () => ({ total: 0 }),
}));

// Versión móvil (UT 1797): las pruebas de las pantallas están escritas para escritorio, así que por defecto
// «no es móvil». Las pruebas de la versión móvil lo cambian con useEsMovil.mockReturnValue(true).
jest.mock('./src/hooks/useEsMovil', () => ({
  ANCHO_MAXIMO_MOVIL: 768,
  ZONA_TACTIL_MINIMA: 44,
  useEsMovil: jest.fn(() => false),
}));

// UT 1139: la campana de notificaciones no consulta nada en las demás pruebas (se prueba aparte)
jest.mock('./src/hooks/useNotificaciones', () => ({
  useNotificaciones: () => ({ notificaciones: [], total: 0 }),
}));
