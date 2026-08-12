create table if not exists public.kyb_cases (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  country_code text not null default 'NG' check (country_code = 'NG'),
  legal_name text not null,
  registration_number text not null,
  entity_type text not null check (entity_type in ('LIMITED_COMPANY', 'BUSINESS_NAME', 'INCORPORATED_TRUSTEES')),
  representative_name text not null,
  representative_email text not null,
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'verified', 'rejected')),
  registry_source text not null default 'manual_review',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists kyb_cases_user_id_idx on public.kyb_cases(user_id);
create index if not exists kyb_cases_registration_number_idx on public.kyb_cases(registration_number);

-- KYB records are accessed through the authenticated backend only.
-- No public client policy is granted for this sensitive business data.
alter table public.kyb_cases enable row level security;
