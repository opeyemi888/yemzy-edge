
create table if not exists public.edge_companions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  source_mode text not null check (source_mode in ('plan', 'independent')),
  linked_plan_id uuid references public.trading_plans(id) on delete set null,
  definition jsonb not null default '{"sections":[]}'::jsonb
    check (jsonb_typeof(definition) = 'object' and jsonb_typeof(definition->'sections') = 'array'),
  status text not null default 'active' check (status in ('active', 'archived')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint edge_companion_source_link_check check (
    (source_mode = 'independent' and linked_plan_id is null)
    or (source_mode = 'plan' and linked_plan_id is not null)
  )
);

create table if not exists public.edge_companion_versions (
  id uuid primary key default gen_random_uuid(),
  companion_id uuid not null references public.edge_companions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version > 0),
  name text not null,
  description text not null default '',
  source_mode text not null check (source_mode in ('plan', 'independent')),
  linked_plan_id uuid,
  definition jsonb not null,
  status text not null check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  unique (companion_id, version)
);

create table if not exists public.edge_companion_sessions (
  id uuid primary key default gen_random_uuid(),
  companion_id uuid not null references public.edge_companions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  companion_version integer not null,
  companion_snapshot jsonb not null,
  linked_plan_id uuid references public.trading_plans(id) on delete set null,
  plan_version integer,
  plan_snapshot jsonb,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  check ((status = 'active' and ended_at is null) or (status <> 'active' and ended_at is not null))
);

create table if not exists public.edge_companion_session_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.edge_companion_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null check (char_length(question_id) between 1 and 100),
  question_text text not null check (char_length(question_text) between 1 and 500),
  answer text not null check (answer in ('yes', 'no', 'not_yet')),
  note text not null default '' check (char_length(note) <= 1000),
  answered_at timestamptz not null default now(),
  unique (session_id, question_id)
);

create index if not exists edge_companions_user_updated_idx
  on public.edge_companions(user_id, updated_at desc);
create index if not exists edge_companion_versions_lookup_idx
  on public.edge_companion_versions(companion_id, version desc);
create index if not exists edge_companion_sessions_user_started_idx
  on public.edge_companion_sessions(user_id, started_at desc);
create index if not exists edge_companion_sessions_active_device_idx
  on public.edge_companion_sessions(user_id, device_id)
  where status = 'active';
create index if not exists edge_companion_answers_session_idx
  on public.edge_companion_session_answers(session_id, answered_at);

create unique index if not exists edge_companion_one_active_per_device_idx
  on public.edge_companion_sessions(user_id, device_id)
  where status = 'active';

create or replace function public.set_edge_companion_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_edge_companions_updated_at on public.edge_companions;
create trigger set_edge_companions_updated_at
before update on public.edge_companions
for each row execute function public.set_edge_companion_updated_at();

alter table public.edge_companions enable row level security;
alter table public.edge_companion_versions enable row level security;
alter table public.edge_companion_sessions enable row level security;
alter table public.edge_companion_session_answers enable row level security;

drop policy if exists "Users manage their own companions" on public.edge_companions;
create policy "Users manage their own companions"
on public.edge_companions for all to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and (
    linked_plan_id is null
    or exists (
      select 1 from public.trading_plans p
      where p.id = linked_plan_id and p.user_id = (select auth.uid())
        and p.interpretation_status = 'confirmed'
    )
  )
);

drop policy if exists "Users read their own companion versions" on public.edge_companion_versions;
create policy "Users read their own companion versions"
on public.edge_companion_versions for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users create their own companion versions" on public.edge_companion_versions;
create policy "Users create their own companion versions"
on public.edge_companion_versions for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.edge_companions c
    where c.id = companion_id and c.user_id = (select auth.uid())
  )
);

drop policy if exists "Users read their own companion sessions" on public.edge_companion_sessions;
create policy "Users read their own companion sessions"
on public.edge_companion_sessions for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users start their own companion sessions" on public.edge_companion_sessions;
create policy "Users start their own companion sessions"
on public.edge_companion_sessions for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.edge_companions c
    where c.id = companion_id and c.user_id = (select auth.uid())
  )
);

drop policy if exists "Users finish their own companion sessions" on public.edge_companion_sessions;
create policy "Users finish their own companion sessions"
on public.edge_companion_sessions for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own companion answers" on public.edge_companion_session_answers;
create policy "Users manage their own companion answers"
on public.edge_companion_session_answers for all to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.edge_companion_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.edge_companion_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
      and s.status = 'active'
  )
);

grant select, insert, update, delete on public.edge_companions to authenticated;
grant select, insert on public.edge_companion_versions to authenticated;
grant select, insert, update on public.edge_companion_sessions to authenticated;
grant select, insert, update, delete on public.edge_companion_session_answers to authenticated;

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
     or jsonb_typeof(p_definition->'sections') <> 'array' then
    raise exception 'Add at least one valid checklist section.';
  end if;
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

create or replace function public.end_edge_companion_session(
  p_session_id uuid,
  p_status text default 'completed'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication is required.'; end if;
  if p_status not in ('completed', 'cancelled') then raise exception 'Invalid session ending status.'; end if;
  update public.edge_companion_sessions
  set status = p_status, ended_at = now()
  where id = p_session_id and user_id = auth.uid() and status = 'active';
  if not found then raise exception 'Active Companion session not found.'; end if;
end;
$$;

revoke all on function public.save_edge_companion(uuid, text, text, text, uuid, jsonb, text) from public, anon;
revoke all on function public.start_edge_companion_session(uuid, uuid) from public, anon;
revoke all on function public.end_edge_companion_session(uuid, text) from public, anon;
grant execute on function public.save_edge_companion(uuid, text, text, text, uuid, jsonb, text) to authenticated;
grant execute on function public.start_edge_companion_session(uuid, uuid) to authenticated;
grant execute on function public.end_edge_companion_session(uuid, text) to authenticated;
