create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  company_name text,
  created_at timestamptz not null default now()
);

create table public.identity_verifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  provider_job_id text not null unique,
  provider_user_id text not null,
  country_code char(2) not null,
  identity_type text not null,
  product text not null,
  status text not null default 'pending',
  result_code text,
  result_text text,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verification_country check (country_code in ('NG', 'ET')),
  constraint verification_type check (identity_type in ('BVN', 'DRIVERS_LICENSE')),
  constraint verification_status check (status in ('pending', 'approved', 'rejected'))
);

create index identity_verifications_user_created_idx on public.identity_verifications (user_id, created_at desc);
create index identity_verifications_status_idx on public.identity_verifications (status);
alter table public.users enable row level security;
alter table public.identity_verifications enable row level security;
