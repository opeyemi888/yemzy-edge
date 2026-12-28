
-- Keep the Companion session snapshot immutable to browser clients.
revoke insert, update on public.edge_companion_sessions from authenticated;
grant select on public.edge_companion_sessions to authenticated;
grant update (status, ended_at) on public.edge_companion_sessions to authenticated;

-- Session creation is performed only by the checked RPC, never by a direct client insert.
drop policy if exists "Users start their own companion sessions" on public.edge_companion_sessions;

create or replace function public.start_edge_companion_session(
  p_companion_id uuid,
  p_device_id uuid
)
returns uuid
language plpgsql
security definer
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

-- A Companion cannot be saved with an empty or malformed checklist.
create or replace function public.save_edge_companion(
  p_companion_id uuid,
  p_name text,
  p_description text,
  p_source_mode text,
  p_linked_plan_id uuid,
  p_definition jsonb,
  p_status text default 'active'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_version integer;
  v_question_count integer;
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := coalesce(p_description, '');
begin
  if v_user_id is null then raise exception 'Authentication is required.'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Companion name must be between 1 and 80 characters.';
  end if;
  if char_length(v_description) > 500 then raise exception 'Description is too long.'; end if;
  if p_source_mode not in ('plan', 'independent') then raise exception 'Invalid Companion source.'; end if;
  if p_status not in ('active', 'archived') then raise exception 'Invalid Companion status.'; end if;
  if p_definition is null or jsonb_typeof(p_definition) <> 'object'
     or jsonb_typeof(p_definition->'sections') <> 'array'
     or jsonb_array_length(p_definition->'sections') = 0 then
    raise exception 'Add at least one checklist section.';
  end if;

  select count(*) into v_question_count
  from jsonb_array_elements(p_definition->'sections') section(value)
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(section.value->'questions') = 'array'
      then section.value->'questions' else '[]'::jsonb end
  ) question(value)
  where char_length(btrim(coalesce(question.value->>'prompt', ''))) between 1 and 500;

  if v_question_count = 0 then raise exception 'Add at least one valid checklist question.'; end if;

  if p_source_mode = 'independent' and p_linked_plan_id is not null then
    raise exception 'An independent Companion cannot be linked to a trading plan.';
  end if;
  if p_source_mode = 'plan' then
    if p_linked_plan_id is null or not exists (
      select 1 from public.trading_plans p
      where p.id = p_linked_plan_id and p.user_id = v_user_id
        and p.interpretation_status = 'confirmed'
    ) then
      raise exception 'Choose one of your confirmed trading plans.';
    end if;
  end if;

  if p_companion_id is null then
    insert into public.edge_companions (
      user_id, name, description, source_mode, linked_plan_id, definition, status, version
    ) values (
      v_user_id, v_name, v_description, p_source_mode, p_linked_plan_id, p_definition, p_status, 1
    ) returning id, version into v_id, v_version;
  else
    update public.edge_companions
    set name = v_name,
        description = v_description,
        source_mode = p_source_mode,
        linked_plan_id = p_linked_plan_id,
        definition = p_definition,
        status = p_status,
        version = version + 1
    where id = p_companion_id and user_id = v_user_id
    returning id, version into v_id, v_version;
    if v_id is null then raise exception 'Companion not found or access denied.'; end if;
  end if;

  insert into public.edge_companion_versions (
    companion_id, user_id, version, name, description, source_mode,
    linked_plan_id, definition, status
  ) values (
    v_id, v_user_id, v_version, v_name, v_description, p_source_mode,
    p_linked_plan_id, p_definition, p_status
  );

  return v_id;
end;
$$;

revoke all on function public.save_edge_companion(uuid, text, text, text, uuid, jsonb, text) from public, anon;
grant execute on function public.save_edge_companion(uuid, text, text, text, uuid, jsonb, text) to authenticated;

-- This event-trigger helper is internal database plumbing, not a public RPC.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
