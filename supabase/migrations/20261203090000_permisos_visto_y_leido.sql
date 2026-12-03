-- UT 1139 (Sistema de notificaciones de tareas y chat) · Permiso para marcar como «visto» y «leído».
-- Sin esto, la app no puede guardar que se abrió una conversación o una práctica: Supabase responde 401
-- («permission denied for table mensajes») y los indicadores de «nuevo» no se apagan nunca.
--
-- Solo CONCEDE permiso de actualización sobre columnas concretas (no sobre toda la tabla):
--   · mensajes.leido                          → al abrir una conversación se marcan como leídos los mensajes de la otra parte.
--   · tareas.visto_por_familia_en / _terapeuta_en → al abrir una práctica o una entrega se guarda cuándo se vio.
-- No cambia ni borra datos y se puede ejecutar varias veces sin error (SQL Editor de Supabase).
--
-- Mismo criterio que en 20261127140000_pacientes_ficha.sql (permisos por columna).
-- Al reactivar RLS, las políticas de actualización de ambas tablas deben seguir permitiendo estas columnas.

grant update (leido) on public.mensajes to anon, authenticated;

grant update (visto_por_familia_en, visto_por_terapeuta_en) on public.tareas to anon, authenticated;

-- Para deshacerlo:
--   revoke update (leido) on public.mensajes from anon, authenticated;
--   revoke update (visto_por_familia_en, visto_por_terapeuta_en) on public.tareas from anon, authenticated;
