create table public.billing_accounts (
  user_id uuid primary key references public.users(id) on delete cascade,
  stripe_customer_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  amount integer not null check (amount <> 0),
  entry_type text not null check (entry_type in ('free_grant', 'purchase', 'verification_reservation', 'verification_release', 'adjustment')),
  reference text not null unique,
  created_at timestamptz not null default now()
);

create index credit_ledger_user_created_idx on public.credit_ledger (user_id, created_at desc);

create table public.billing_events (
  id text primary key,
  event_type text not null,
  created_at timestamptz not null default now()
);

alter table public.billing_accounts enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.billing_events enable row level security;

insert into public.billing_accounts (user_id)
select id from public.users
on conflict (user_id) do nothing;

insert into public.credit_ledger (user_id, amount, entry_type, reference)
select id, 3, 'free_grant', 'free-grant:' || id::text from public.users
on conflict (reference) do nothing;

create or replace function public.initialize_user_billing()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.billing_accounts (user_id) values (new.id)
  on conflict (user_id) do nothing;
  insert into public.credit_ledger (user_id, amount, entry_type, reference)
  values (new.id, 3, 'free_grant', 'free-grant:' || new.id::text)
  on conflict (reference) do nothing;
  return new;
end;
$$;

drop trigger if exists initialize_user_billing_after_insert on public.users;
create trigger initialize_user_billing_after_insert
after insert on public.users
for each row execute function public.initialize_user_billing();
