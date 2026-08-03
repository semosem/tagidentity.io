create or replace function public.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, full_name, company_name)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    nullif(new.raw_user_meta_data ->> 'company_name', '')
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = excluded.full_name,
      company_name = excluded.company_name;

  return new;
end;
$$;

drop trigger if exists sync_auth_user_profile on auth.users;
create trigger sync_auth_user_profile
after insert or update of email, raw_user_meta_data on auth.users
for each row execute function public.sync_auth_user_profile();

insert into public.users (id, email, full_name, company_name)
select
  id,
  email,
  coalesce(
    nullif(raw_user_meta_data ->> 'full_name', ''),
    split_part(email, '@', 1)
  ),
  nullif(raw_user_meta_data ->> 'company_name', '')
from auth.users
on conflict (id) do nothing;
