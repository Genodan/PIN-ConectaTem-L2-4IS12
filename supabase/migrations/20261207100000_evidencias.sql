-- Nueva interfaz (KAIRÓS) · «Corregir prácticas» (pestaña «Evidencias» de la terapeuta).
--
-- Añade a las prácticas (tabla tareas) dos columnas opcionales:
--   · titulo             → título que la terapeuta puede ponerle al encargarla. Si está vacío, la app muestra
--                          el nombre del módulo. (El campo para escribirlo al crear la práctica va aparte.)
--   · comentario_familia → lo que la familia le cuenta a la terapeuta al enviar la práctica
--                          («La familia nos cuenta»). También opcional.
--
-- No cambia ni borra datos y se puede ejecutar varias veces sin error (SQL Editor de Supabase).
-- Permisos por columna, mismo criterio que en 20261127140000_pacientes_ficha.sql: la app puede leer las dos,
-- escribir el título al crear la práctica y guardar el comentario al enviarla.

alter table public.tareas add column if not exists titulo text;
alter table public.tareas add column if not exists comentario_familia text;

grant select (titulo, comentario_familia) on public.tareas to anon, authenticated;
grant insert (titulo) on public.tareas to anon, authenticated;
grant update (titulo, comentario_familia) on public.tareas to anon, authenticated;

-- Para deshacerlo (se pierden los títulos y comentarios guardados):
--   alter table public.tareas drop column if exists comentario_familia;
--   alter table public.tareas drop column if exists titulo;
