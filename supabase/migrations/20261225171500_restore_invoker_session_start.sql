
-- Keep session creation under invoker RLS while validating immutable snapshots.
drop policy if exists "Users start their own companion sessions" on public.edge_companion_sessions;
create policy "Users start their own companion sessions"
on public.edge_companion_sessions for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.edge_companions c
    where c.id = companion_id
      and c.user_id = (select auth.uid())
      and c.status = 'active'
      and c.version = companion_version
      and linked_plan_id is not distinct from c.linked_plan_id
      and companion_snapshot = jsonb_build_object(
        'id', c.id, 'name', c.name, 'description', c.description,
        'source_mode', c.source_mode, 'linked_plan_id', c.linked_plan_id,
        'version', c.version, 'definition', c.definition
      )
      and (
        (
          c.linked_plan_id is null
          and plan_version is null
          and plan_snapshot is null
        )
        or exists (
          select 1 from public.trading_plans p
          where p.id = c.linked_plan_id
            and p.user_id = (select auth.uid())
            and p.status = 'active'
            and p.interpretation_status = 'confirmed'
            and p.version = plan_version
            and plan_snapshot = jsonb_build_object(
              'id', p.id, 'name', p.name, 'version', p.version,
              'interpretation', p.interpretation, 'confirmed_at', p.confirmed_at
            )
        )
      )
  )
);

grant insert on public.edge_companion_sessions to authenticated;

create or replace function public.start_edge_companion_session(
  p_companion_id uuid,
  p_device_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_companion public.edge_companions%rowtype;
  v_plan public.trading_plans%rowtype;
  v_session_id uuid;
  v_plan_snapshot jsonb;
begin
  if v_user_id is null then raise exception 'Authentication is required.'; end if;
  if p_device_id is null then raise exception 'Device identifier is required.'; end if;

  select * into v_companion
  from public.edge_companions c
  where c.id = p_companion_id and c.user_id = v_user_id and c.status = 'active'
  for update;

  if not found then raise exception 'Active Companion not found.'; end if;

  if exists (
    select 1 from public.edge_companion_sessions s
    where s.user_id = v_user_id and s.device_id = p_device_id and s.status = 'active'
  ) then
    raise exception 'Finish your active Companion session on this device before starting another.';
  end if;

  if v_companion.linked_plan_id is not null then
    select * into v_plan
    from public.trading_plans p
    where p.id = v_companion.linked_plan_id and p.user_id = v_user_id
      and p.interpretation_status = 'confirmed' and p.status = 'active';
    if not found then raise exception 'The linked trading plan is no longer active and confirmed. Review it before starting.'; end if;
    v_plan_snapshot := jsonb_build_object(
      'id', v_plan.id, 'name', v_plan.name, 'version', v_plan.version,
      'interpretation', v_plan.interpretation, 'confirmed_at', v_plan.confirmed_at
    );
  end if;

  insert into public.edge_companion_sessions (
    companion_id, user_id, device_id, companion_version, companion_snapshot,
    linked_plan_id, plan_version, plan_snapshot, status
  ) values (
    v_companion.id, v_user_id, p_device_id, v_companion.version,
    jsonb_build_object(
      'id', v_companion.id, 'name', v_companion.name, 'description', v_companion.description,
      'source_mode', v_companion.source_mode, 'linked_plan_id', v_companion.linked_plan_id,
      'version', v_companion.version, 'definition', v_companion.definition
    ),
    v_companion.linked_plan_id, v_plan.version, v_plan_snapshot, 'active'
  ) returning id into v_session_id;

  return v_session_id;
end;
$$;

revoke all on function public.start_edge_companion_session(uuid, uuid) from public, anon;
grant execute on function public.start_edge_companion_session(uuid, uuid) to authenticated;
