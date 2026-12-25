
alter table public.edge_companions
  drop constraint if exists edge_companions_linked_plan_id_fkey;

alter table public.edge_companions
  add constraint edge_companions_linked_plan_id_fkey
  foreign key (linked_plan_id)
  references public.trading_plans(id)
  on delete restrict;
