-- Allow journal entries to be saved as incomplete drafts and resumed later.
alter table public.trading_journal_trades
  drop constraint if exists trading_journal_trades_status_check;

alter table public.trading_journal_trades
  add constraint trading_journal_trades_status_check
  check (status in ('Draft', 'Open', 'Closed'));

alter table public.trading_journal_trades
  alter column account_name drop not null,
  alter column market drop not null,
  alter column instrument drop not null,
  alter column direction drop not null,
  alter column opened_at drop not null;

-- A closed trade still needs a real close timestamp.
alter table public.trading_journal_trades
  drop constraint if exists closed_trade_has_close_time;

alter table public.trading_journal_trades
  add constraint closed_trade_has_close_time
  check (status <> 'Closed' or closed_at is not null);

create index if not exists trading_journal_trades_user_draft_updated_idx
  on public.trading_journal_trades(user_id, updated_at desc)
  where status = 'Draft';
