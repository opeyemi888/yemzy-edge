alter table public.edge_companion_sessions
  alter column companion_id drop not null;

alter table public.edge_companion_sessions
  drop constraint if exists edge_companion_sessions_companion_id_fkey;

alter table public.edge_companion_sessions
  add constraint edge_companion_sessions_companion_id_fkey
  foreign key (companion_id) references public.edge_companions(id) on delete set null;

alter table public.edge_companions
  drop constraint if exists edge_companions_linked_plan_id_fkey;

alter table public.edge_companions
  add constraint edge_companions_linked_plan_id_fkey
  foreign key (linked_plan_id) references public.trading_plans(id) on delete set null;
