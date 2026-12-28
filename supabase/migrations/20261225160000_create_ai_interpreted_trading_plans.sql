create table if not exists public.trading_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Untitled trading plan' check (char_length(name) between 1 and 100),
  original_text text not null check (char_length(original_text) between 10 and 20000),
  interpretation jsonb,
  interpretation_status text not null default 'draft'
    check (interpretation_status in ('draft', 'confirmed')),
  status text not null default 'active'
    check (status in ('active', 'paused', 'archived')),
  version integer not null default 1 check (version > 0),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint confirmed_plan_has_interpretation
    check (interpretation_status <> 'confirmed' or interpretation is not null)
);

create table if not exists public.trading_plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.trading_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version > 0),
  name text not null,
  original_text text not null,
  interpretation jsonb,
  interpretation_status text not null check (interpretation_status in ('draft', 'confirmed')),
  status text not null check (status in ('active', 'paused', 'archived')),
  created_at timestamptz not null default now(),
  unique (plan_id, version)
);

create index if not exists trading_plans_user_updated_idx
  on public.trading_plans(user_id, updated_at desc);
create index if not exists trading_plans_user_status_idx
  on public.trading_plans(user_id, status);
create index if not exists trading_plan_versions_plan_version_idx
  on public.trading_plan_versions(plan_id, version desc);

create or replace function public.set_trading_plan_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_trading_plans_updated_at on public.trading_plans;
create trigger set_trading_plans_updated_at
before update on public.trading_plans
for each row execute function public.set_trading_plan_updated_at();

alter table public.trading_plans enable row level security;
alter table public.trading_plan_versions enable row level security;

drop policy if exists "Users manage their own trading plans" on public.trading_plans;
create policy "Users manage their own trading plans"
on public.trading_plans for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users read their own trading plan versions" on public.trading_plan_versions;
create policy "Users read their own trading plan versions"
on public.trading_plan_versions for select to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.trading_plans p
    where p.id = plan_id and p.user_id = (select auth.uid())
  )
);

drop policy if exists "Users create their own trading plan versions" on public.trading_plan_versions;
create policy "Users create their own trading plan versions"
on public.trading_plan_versions for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.trading_plans p
    where p.id = plan_id and p.user_id = (select auth.uid())
  )
);

grant select, insert, update on public.trading_plans to authenticated;
grant select, insert on public.trading_plan_versions to authenticated;

create or replace function public.save_trading_plan(
  p_plan_id uuid,
  p_name text,
  p_original_text text,
  p_interpretation jsonb,
  p_interpretation_status text,
  p_status text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_plan_id uuid;
  v_version integer;
  v_name text := coalesce(nullif(btrim(p_name), ''), 'Untitled trading plan');
begin
  if v_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_original_text is null or char_length(btrim(p_original_text)) < 10
     or char_length(p_original_text) > 20000 then
    raise exception 'Your trading plan must contain between 10 and 20000 characters.';
  end if;
  if char_length(v_name) > 100 then
    raise exception 'Plan name must be 100 characters or fewer.';
  end if;
  if p_interpretation_status not in ('draft', 'confirmed') then
    raise exception 'Invalid interpretation status.';
  end if;
  if p_status not in ('active', 'paused', 'archived') then
    raise exception 'Invalid plan status.';
  end if;
  if p_interpretation_status = 'confirmed' and p_interpretation is null then
    raise exception 'A plan must be interpreted before it can be confirmed.';
  end if;

  if p_plan_id is null then
    insert into public.trading_plans (
      user_id, name, original_text, interpretation,
      interpretation_status, status, version, confirmed_at
    ) values (
      v_user_id, v_name, btrim(p_original_text), p_interpretation,
      p_interpretation_status, p_status, 1,
      case when p_interpretation_status = 'confirmed' then now() else null end
    )
    returning id, version into v_plan_id, v_version;
  else
    update public.trading_plans
    set name = v_name,
        original_text = btrim(p_original_text),
        interpretation = p_interpretation,
        interpretation_status = p_interpretation_status,
        status = p_status,
        version = version + 1,
        confirmed_at = case when p_interpretation_status = 'confirmed' then now() else null end
    where id = p_plan_id and user_id = v_user_id
    returning id, version into v_plan_id, v_version;

    if v_plan_id is null then
      raise exception 'Trading plan not found or access denied.';
    end if;
  end if;

  insert into public.trading_plan_versions (
    plan_id, user_id, version, name, original_text,
    interpretation, interpretation_status, status
  ) values (
    v_plan_id, v_user_id, v_version, v_name, btrim(p_original_text),
    p_interpretation, p_interpretation_status, p_status
  );

  return v_plan_id;
end;
$$;

revoke all on function public.save_trading_plan(uuid, text, text, jsonb, text, text) from public, anon;
grant execute on function public.save_trading_plan(uuid, text, text, jsonb, text, text) to authenticated;
