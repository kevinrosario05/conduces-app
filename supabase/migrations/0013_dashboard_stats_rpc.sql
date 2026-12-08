-- =========================================================================
-- 0013_dashboard_stats_rpc.sql
-- Agregados del Dashboard calculados en Postgres (count/sum/distinct), sin
-- transferir las filas a la aplicación. Reemplaza las dos queries que
-- getDashboardStats hacía y luego reducía en JS.
--
-- Mismos filtros: solo conduces con status='active'. La fecha de "hoy" la
-- envía la aplicación (BUSINESS_TIMEZONE) para no depender de la hora del
-- servidor Postgres.
-- =========================================================================

create or replace function public.get_dashboard_stats(
  p_today date,
  p_month_start date
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with today_data as (
    select ration_quantity, school_id
      from public.delivery_notes
     where date = p_today
       and status = 'active'
  )
  select jsonb_build_object(
    'deliveriesToday', (select count(*) from today_data),
    'rationsToday', coalesce((select sum(ration_quantity) from today_data), 0),
    'schoolsServedToday', (select count(distinct school_id) from today_data),
    'rationsThisMonth', coalesce(
      (select sum(ration_quantity)
         from public.delivery_notes
        where date between p_month_start and p_today
          and status = 'active'),
      0
    )
  );
$$;

comment on function public.get_dashboard_stats(date, date) is
  'Agregados del Dashboard (totales del día y del mes) en una sola llamada. Reemplaza el fetch de filas + reduce en JS del service reports para que no se degrade al crecer el volumen.';

grant execute on function public.get_dashboard_stats(date, date) to authenticated;
