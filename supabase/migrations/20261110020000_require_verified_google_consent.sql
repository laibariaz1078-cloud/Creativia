create table public.google_signup_consents (
  google_subject text primary key check (char_length(google_subject) between 1 and 255),
  legal_consent_version text not null check (legal_consent_version = '2026-11-06.1'),
  accepted_at timestamptz not null,
  expires_at timestamptz not null,
  check (expires_at > accepted_at)
);

alter table public.google_signup_consents enable row level security;
revoke all on public.google_signup_consents from public, anon, authenticated;
grant all on public.google_signup_consents to service_role;

create function public.record_google_signup_consent(
  p_google_subject text,
  p_legal_consent_version text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Google signup consent can only be recorded by the trusted backend.';
  end if;

  if nullif(btrim(p_google_subject), '') is null
    or p_legal_consent_version is distinct from '2026-11-06.1' then
    raise exception 'Current legal consent is required.';
  end if;

  delete from public.google_signup_consents
  where expires_at <= pg_catalog.now();

  insert into public.google_signup_consents (
    google_subject,
    legal_consent_version,
    accepted_at,
    expires_at
  )
  values (
    p_google_subject,
    p_legal_consent_version,
    pg_catalog.now(),
    pg_catalog.now() + interval '10 minutes'
  )
  on conflict (google_subject) do update
  set legal_consent_version = excluded.legal_consent_version,
      accepted_at = excluded.accepted_at,
      expires_at = excluded.expires_at;
end;
$$;

revoke all on function public.record_google_signup_consent(text, text) from public, anon, authenticated;
grant execute on function public.record_google_signup_consent(text, text) to service_role;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
  consent_version text;
  consent_accepted_at timestamptz;
  auth_provider text;
begin
  auth_provider := coalesce(new.raw_app_meta_data ->> 'provider', '');
  profile_name := nullif(
    btrim(coalesce(
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'given_name',
      ''
    )),
    ''
  );
  consent_version := new.raw_user_meta_data ->> 'legal_version';

  if auth_provider = 'google' then
    profile_name := coalesce(profile_name, 'Google User');
    delete from public.google_signup_consents as consent
    where consent.google_subject = new.raw_user_meta_data ->> 'sub'
      and consent.legal_consent_version = '2026-11-06.1'
      and consent.expires_at > pg_catalog.now()
    returning consent.legal_consent_version, consent.accepted_at
      into consent_version, consent_accepted_at;

    if not found then
      raise exception 'Current legal consent is required.';
    end if;
  else
    consent_accepted_at := pg_catalog.now();
  end if;

  if profile_name is null or char_length(profile_name) < 2 or char_length(profile_name) > 80 then
    raise exception 'A valid profile name is required.';
  end if;

  if consent_version is distinct from '2026-11-06.1' then
    raise exception 'Current legal consent is required.';
  end if;

  insert into public.profiles (
    id,
    name,
    password_login_enabled,
    legal_consent_version,
    legal_consent_accepted_at
  )
  values (
    new.id,
    profile_name,
    auth_provider <> 'google',
    consent_version,
    consent_accepted_at
  );

  return new;
end;
$$;
