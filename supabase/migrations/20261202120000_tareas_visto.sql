-- UT 1139 (Sistema de notificaciones de tareas y chat) · Cuándo vio cada parte lo nuevo de una práctica.
-- Los puntos de «nuevo» (tarea asignada, feedback enviado, práctica recibida) dependen de saber si la familia o la
-- terapeuta ya lo han abierto. Hoy eso no se guarda en ningún sitio, y por eso el aviso reaparece al recargar.
--
-- Solo AÑADE dos columnas a «tareas» (vacías = «todavía no visto»). No cambia ni borra nada existente, así que la
-- versión de la app que ya está desplegada sigue funcionando igual. Se puede ejecutar varias veces sin error.
--
-- Cómo se usan (la app compara estas fechas con las de la propia práctica):
--   · Familia: tarea nueva = visto_por_familia_en vacío; feedback nuevo = práctica «evaluada» cuyo feedback se envió
--     (feedbacks.enviado_en) DESPUÉS de visto_por_familia_en.
--   · Terapeuta: entrega nueva = práctica «completada» con visto_por_terapeuta_en vacío.
--
-- IMPORTANTE: ejecutar ANTES de desplegar la versión de la app que lee estas columnas; si no, la lista de
-- prácticas falla («column tareas.visto_por_familia_en does not exist»).

do $$
begin
  -- Solo la primera vez: así, si alguien vuelve a ejecutar el script, no se marcan como «vistas» las novedades pendientes.
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tareas' and column_name = 'visto_por_familia_en'
  ) then
    -- 1. Columnas nuevas (opcionales)
    alter table public.tareas
      add column visto_por_familia_en timestamptz,
      add column visto_por_terapeuta_en timestamptz;

    -- 2. Lo que ya existe hoy se da por visto: así no se enciende ningún punto con datos antiguos
    update public.tareas set visto_por_familia_en = now();
    update public.tareas set visto_por_terapeuta_en = now() where estado in ('completada', 'evaluada');
  end if;
end $$;

comment on column public.tareas.visto_por_familia_en is
  'Última vez que la familia abrió esta práctica (UT 1139). Null = tarea nueva, sin abrir. Un feedback enviado después de esta fecha es nuevo.';
comment on column public.tareas.visto_por_terapeuta_en is
  'Cuándo abrió la terapeuta la entrega de esta práctica (UT 1139). Null con la práctica «completada» = entrega nueva.';

-- 3. Tiempo real: los puntos se actualizan solos cuando cambia una práctica (se asigna, se envía, recibe feedback).
--    Es seguro aunque la tabla ya estuviera en la publicación.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tareas'
  ) then
    alter publication supabase_realtime add table public.tareas;
  end if;
end $$;

-- Para deshacerlo (nada de lo anterior lo usa todavía):
--   alter table public.tareas
--     drop column if exists visto_por_familia_en,
--     drop column if exists visto_por_terapeuta_en;
