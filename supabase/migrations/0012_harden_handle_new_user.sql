-- =========================================================================
-- 0012_harden_handle_new_user.sql
-- Endurece el trigger `handle_new_user` para que NUNCA lea el rol desde
-- `auth.users.raw_user_meta_data`. El rol se decide siempre en el servidor
-- y por defecto es 'digitador'. Elevar a 'admin' o 'consulta' requiere un
-- UPDATE explícito sobre `public.profiles` (o el flujo del script
-- `scripts/seed-admin.ts`, que ya hace ese upsert explícito tras crear el
-- usuario con la Admin API).
--
-- Por qué:
-- La versión anterior tomaba `coalesce(raw_user_meta_data ->> 'role',
-- 'digitador')`. En un proyecto cerrado (sin auto-signup, usuarios creados
-- solo por admin via Service Role) eso es inofensivo. Pero si en algún
-- momento se habilita el auto-signup en Supabase (*Authentication →
-- Providers → Email → Enable sign-ups*), cualquiera podría registrarse
-- enviando `{"role":"admin"}` en el metadata del cliente y quedar como
-- administrador automáticamente. Mejor cerrar esa puerta antes de que se
-- abra por descuido.
--
-- Compatibilidad:
-- `scripts/seed-admin.ts` sigue funcionando sin cambios: después de
-- `auth.admin.createUser({...})` ya hace un `upsert` explícito con
-- `{role:'admin', active:true}` sobre `public.profiles`, y ese upsert sí
-- es autoritativo. El `role` dentro de `user_metadata` del script queda
-- como ruido inofensivo — se puede limpiar en una pasada futura.
-- =========================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Rol: SIEMPRE 'digitador' por defecto. El rol no se lee del metadata del
  -- cliente para que un auto-signup habilitado por error no pueda escalar.
  -- Para crear un admin: usar scripts/seed-admin.ts o un UPDATE explícito
  -- sobre public.profiles ejecutado por otro admin.
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.email),
    'digitador'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Crea el perfil de aplicación cuando se registra un usuario en auth.users. Siempre asigna rol digitador; la elevación a admin/consulta se hace por UPDATE explícito sobre public.profiles.';

-- -------------------------------------------------------------------------
-- Aviso de higiene: si existen usuarios cuyo `role` en el metadata difiere
-- del rol real en `profiles`, se registra un NOTICE para que el mantenedor
-- revise manualmente. No se modifica ningún dato — el objetivo es detectar
-- rastros de una posible escalada previa si el sistema estuvo abierto con
-- auto-signup en algún momento. Es seguro ejecutar varias veces.
-- -------------------------------------------------------------------------
do $$
declare
  v_suspicious integer;
begin
  select count(*) into v_suspicious
  from auth.users u
  join public.profiles p on p.id = u.id
  where coalesce(u.raw_user_meta_data ->> 'role', '') <> ''
    and coalesce(u.raw_user_meta_data ->> 'role', '') <> p.role;

  if v_suspicious > 0 then
    raise notice
      'Aviso: % usuario(s) tienen `raw_user_meta_data.role` distinto al rol real en profiles. Revisar manualmente con: select u.id, u.email, u.raw_user_meta_data->>''role'' as meta_role, p.role as real_role from auth.users u join public.profiles p on p.id=u.id where coalesce(u.raw_user_meta_data->>''role'','''') not in ('''', p.role);',
      v_suspicious;
  end if;
end $$;
