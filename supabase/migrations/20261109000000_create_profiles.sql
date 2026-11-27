create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  phone text not null default '' check (char_length(phone) <= 40),
  job_title text not null default '' check (char_length(job_title) <= 80),
  password_login_enabled boolean not null default true,
  role text not null default 'user' check (role in ('user', 'admin')),
  legal_consent_version text not null,
  legal_consent_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, phone, job_title) on public.profiles to authenticated;

create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own editable profile fields"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
  consent_version text;
begin
  profile_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), '');
  consent_version := new.raw_user_meta_data ->> 'legal_version';

  if profile_name is null or char_length(profile_name) < 2 or char_length(profile_name) > 80 then
    raise exception 'A valid profile name is required.';
  end if;

  if consent_version is distinct from '2026-11-06.1' then
    raise exception 'Current legal consent is required.';
  end if;

  insert into public.profiles (
    id,
    name,
    legal_consent_version,
    legal_consent_accepted_at
  )
  values (
    new.id,
    profile_name,
    consent_version,
    now()
  );

  return new;
end;
$$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row
  execute function public.create_profile_for_new_user();

create function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_profile_updated_at() from public, anon, authenticated;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_profile_updated_at();
