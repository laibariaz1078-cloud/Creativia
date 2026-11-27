create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
  consent_version text;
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
    consent_version := '2026-11-06.1';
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
    now()
  );

  return new;
end;
$$;
