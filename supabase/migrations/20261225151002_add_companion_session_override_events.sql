
create table if not exists public.edge_companion_session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.edge_companion_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('rule_override')),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists edge_companion_session_events_session_idx
  on public.edge_companion_session_events(session_id, created_at);

alter table public.edge_companion_session_events enable row level security;

create policy "Users read their own Companion session events"
on public.edge_companion_session_events for select to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.edge_companion_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  )
);

create policy "Users record events in their active Companion sessions"
on public.edge_companion_session_events for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.edge_companion_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
      and s.status = 'active'
  )
);

grant select, insert on public.edge_companion_session_events to authenticated;
