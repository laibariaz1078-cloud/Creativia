create table public.stripe_customers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null default 'stripe' check (provider = 'stripe'),
  provider_subscription_id text not null unique,
  provider_customer_id text not null references public.stripe_customers (stripe_customer_id) on delete cascade,
  plan_type text not null check (plan_type in ('monthly', 'yearly')),
  amount_minor integer not null check (amount_minor >= 0),
  currency text not null check (currency = 'USD'),
  status text not null check (status in (
    'active', 'past_due', 'canceled', 'incomplete',
    'incomplete_expired', 'trialing', 'unpaid', 'paused'
  )),
  started_at timestamptz,
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_user_period_idx
  on public.subscriptions (user_id, current_period_end desc);

create table public.download_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_id text not null check (char_length(request_id) between 16 and 120),
  status text not null check (status in ('reserved', 'completed', 'failed')),
  reserved_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz not null,
  primary key (user_id, request_id)
);

create index download_usage_completed_idx
  on public.download_usage (user_id, completed_at)
  where status = 'completed';

create index download_usage_reservation_idx
  on public.download_usage (user_id, expires_at)
  where status = 'reserved';

create table public.stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.stripe_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.download_usage enable row level security;
alter table public.stripe_webhook_events enable row level security;

revoke all on public.stripe_customers from anon, authenticated;
revoke all on public.subscriptions from anon, authenticated;
revoke all on public.download_usage from anon, authenticated;
revoke all on public.stripe_webhook_events from anon, authenticated;

grant select on public.subscriptions to authenticated;
grant select on public.download_usage to authenticated;
grant all on public.stripe_customers, public.subscriptions, public.download_usage, public.stripe_webhook_events to service_role;

create policy "Users can read their own subscriptions"
  on public.subscriptions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own download usage"
  on public.download_usage
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create function public.get_server_entitlements(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_time_utc timestamptz := now();
  month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  month_end timestamptz := (date_trunc('month', now() at time zone 'UTC') + interval '1 month') at time zone 'UTC';
  selected_subscription public.subscriptions%rowtype;
  has_pro boolean := false;
  completed_count integer := 0;
  reserved_count integer := 0;
begin
  select *
    into selected_subscription
    from public.subscriptions
    where user_id = p_user_id
    order by
      case
        when status in ('active', 'canceled')
          and current_period_start <= current_time_utc
          and current_period_end > current_time_utc then 0
        else 1
      end,
      current_period_end desc,
      updated_at desc
    limit 1;

  has_pro := found
    and selected_subscription.status in ('active', 'canceled')
    and selected_subscription.current_period_start <= current_time_utc
    and selected_subscription.current_period_end > current_time_utc;

  select count(*)::integer
    into completed_count
    from public.download_usage
    where user_id = p_user_id
      and status = 'completed'
      and completed_at >= month_start
      and completed_at < month_end;

  select count(*)::integer
    into reserved_count
    from public.download_usage
    where user_id = p_user_id
      and status = 'reserved'
      and expires_at > current_time_utc;

  return jsonb_build_object(
    'plan', case when has_pro then 'pro' else 'free' end,
    'subscription', case when selected_subscription.id is null then null else jsonb_build_object(
      'planType', selected_subscription.plan_type,
      'billingInterval', case when selected_subscription.plan_type = 'yearly' then 'year' else 'month' end,
      'status', selected_subscription.status,
      'amount', selected_subscription.amount_minor / 100.0,
      'currency', selected_subscription.currency,
      'startedAt', selected_subscription.started_at,
      'currentPeriodStart', selected_subscription.current_period_start,
      'currentPeriodEnd', selected_subscription.current_period_end,
      'cancelAtPeriodEnd', selected_subscription.cancel_at_period_end,
      'provider', selected_subscription.provider
    ) end,
    'limits', jsonb_build_object(
      'templatesPerCategory', null,
      'savedDesigns', case when has_pro then null else 5 end,
      'downloadsPerUtcMonth', case when has_pro then null else 10 end
    ),
    'usage', jsonb_build_object(
      'downloadsThisUtcMonth', completed_count,
      'downloadsPending', reserved_count,
      'downloadsRemainingThisUtcMonth', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count) end,
      'downloadTrackingEnabled', true,
      'monthStart', month_start,
      'monthEnd', month_end
    ),
    'access', jsonb_build_object(
      'premiumTemplates', true,
      'premiumFonts', true,
      'advancedEffects', true,
      'advancedLayers', true,
      'advancedEditor', true
    )
  );
end;
$$;

create function public.reserve_server_download(p_user_id uuid, p_request_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_time_utc timestamptz := now();
  month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  month_end timestamptz := (date_trunc('month', now() at time zone 'UTC') + interval '1 month') at time zone 'UTC';
  previous_usage public.download_usage%rowtype;
  completed_count integer := 0;
  reserved_count integer := 0;
  has_pro boolean := false;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  select exists (
    select 1 from public.subscriptions
    where user_id = p_user_id
      and status in ('active', 'canceled')
      and current_period_start <= current_time_utc
      and current_period_end > current_time_utc
  ) into has_pro;

  select count(*)::integer into completed_count
    from public.download_usage
    where user_id = p_user_id
      and status = 'completed'
      and completed_at >= month_start
      and completed_at < month_end;
  select count(*)::integer into reserved_count
    from public.download_usage
    where user_id = p_user_id
      and status = 'reserved'
      and expires_at > current_time_utc;

  select * into previous_usage
    from public.download_usage
    where user_id = p_user_id and request_id = p_request_id
    for update;
  if found then
    if previous_usage.status = 'completed'
      or (previous_usage.status = 'reserved' and previous_usage.expires_at > current_time_utc) then
      return jsonb_build_object(
        'requestId', p_request_id,
        'status', previous_usage.status,
        'idempotent', true,
        'plan', case when has_pro then 'pro' else 'free' end,
        'completed', completed_count,
        'reserved', reserved_count,
        'remaining', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count) end
      );
    end if;
    raise exception 'DOWNLOAD_RESERVATION_FINISHED';
  end if;

  if not has_pro and completed_count + reserved_count >= 10 then
    raise exception 'DOWNLOAD_LIMIT_REACHED';
  end if;

  insert into public.download_usage (user_id, request_id, status, reserved_at, expires_at)
  values (p_user_id, p_request_id, 'reserved', current_time_utc, current_time_utc + interval '30 minutes');

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'reserved',
    'idempotent', false,
    'plan', case when has_pro then 'pro' else 'free' end,
    'completed', completed_count,
    'reserved', reserved_count + 1,
    'remaining', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count - 1) end
  );
end;
$$;

create function public.finish_server_download(p_user_id uuid, p_request_id text, p_succeeded boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_time_utc timestamptz := now();
  month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  month_end timestamptz := (date_trunc('month', now() at time zone 'UTC') + interval '1 month') at time zone 'UTC';
  selected_usage public.download_usage%rowtype;
  final_status text;
  completed_count integer := 0;
  reserved_count integer := 0;
  has_pro boolean := false;
begin
  select * into selected_usage
    from public.download_usage
    where user_id = p_user_id and request_id = p_request_id
    for update;
  if not found then
    raise exception 'DOWNLOAD_RESERVATION_NOT_FOUND';
  end if;

  select exists (
    select 1 from public.subscriptions
    where user_id = p_user_id
      and status in ('active', 'canceled')
      and current_period_start <= current_time_utc
      and current_period_end > current_time_utc
  ) into has_pro;

  if selected_usage.status = 'completed' then
    select count(*)::integer into completed_count
      from public.download_usage
      where user_id = p_user_id
        and status = 'completed'
        and completed_at >= month_start
        and completed_at < month_end;
    select count(*)::integer into reserved_count
      from public.download_usage
      where user_id = p_user_id
        and status = 'reserved'
        and expires_at > current_time_utc;
    return jsonb_build_object(
      'requestId', p_request_id,
      'status', 'completed',
      'idempotent', true,
      'plan', case when has_pro then 'pro' else 'free' end,
      'completed', completed_count,
      'reserved', reserved_count,
      'remaining', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count) end
    );
  end if;
  if selected_usage.status = 'failed' then
    if not p_succeeded then
      select count(*)::integer into completed_count
        from public.download_usage
        where user_id = p_user_id
          and status = 'completed'
          and completed_at >= month_start
          and completed_at < month_end;
      select count(*)::integer into reserved_count
        from public.download_usage
        where user_id = p_user_id
          and status = 'reserved'
          and expires_at > current_time_utc;
      return jsonb_build_object(
        'requestId', p_request_id,
        'status', 'failed',
        'idempotent', true,
        'plan', case when has_pro then 'pro' else 'free' end,
        'completed', completed_count,
        'reserved', reserved_count,
        'remaining', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count) end
      );
    end if;
    raise exception 'DOWNLOAD_RESERVATION_FINISHED';
  end if;
  if selected_usage.expires_at <= current_time_utc then
    update public.download_usage set status = 'failed' where user_id = p_user_id and request_id = p_request_id;
    select count(*)::integer into completed_count
      from public.download_usage
      where user_id = p_user_id
        and status = 'completed'
        and completed_at >= month_start
        and completed_at < month_end;
    select count(*)::integer into reserved_count
      from public.download_usage
      where user_id = p_user_id
        and status = 'reserved'
        and expires_at > current_time_utc;
    return jsonb_build_object(
      'requestId', p_request_id,
      'status', 'failed',
      'idempotent', false,
      'error', 'DOWNLOAD_RESERVATION_EXPIRED',
      'plan', case when has_pro then 'pro' else 'free' end,
      'completed', completed_count,
      'reserved', reserved_count,
      'remaining', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count) end
    );
  end if;

  final_status := case when p_succeeded then 'completed' else 'failed' end;
  update public.download_usage
    set status = final_status,
        completed_at = case when p_succeeded then current_time_utc else null end
    where user_id = p_user_id and request_id = p_request_id;

  select count(*)::integer into completed_count
    from public.download_usage
    where user_id = p_user_id
      and status = 'completed'
      and completed_at >= month_start
      and completed_at < month_end;
  select count(*)::integer into reserved_count
    from public.download_usage
    where user_id = p_user_id
      and status = 'reserved'
      and expires_at > current_time_utc;

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', final_status,
    'idempotent', false,
    'plan', case when has_pro then 'pro' else 'free' end,
    'completed', completed_count,
    'reserved', reserved_count,
    'remaining', case when has_pro then null else greatest(0, 10 - completed_count - reserved_count) end
  );
end;
$$;

create function public.apply_stripe_subscription_event(
  p_event_id text,
  p_event_type text,
  p_user_id uuid default null,
  p_customer_id text default null,
  p_subscription_id text default null,
  p_plan_type text default null,
  p_amount_minor integer default null,
  p_status text default null,
  p_started_at timestamptz default null,
  p_period_start timestamptz default null,
  p_period_end timestamptz default null,
  p_cancel_at_period_end boolean default null,
  p_observed_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_event_id text;
  mapped_user_id uuid;
  existing_user_id uuid;
  existing_customer_id text;
  existing_observed_at timestamptz;
  applied_count integer;
begin
  if p_event_id is not null then
    insert into public.stripe_webhook_events (event_id, event_type)
    values (p_event_id, p_event_type)
    on conflict (event_id) do nothing
    returning event_id into inserted_event_id;
    if inserted_event_id is null then
      return jsonb_build_object('duplicate', true, 'applied', false);
    end if;
  end if;

  if p_subscription_id is null then
    return jsonb_build_object('duplicate', false, 'applied', false, 'ignored', true);
  end if;
  if p_user_id is null or p_customer_id is null then
    raise exception 'STRIPE_MAPPING_INVALID';
  end if;

  select user_id into mapped_user_id
    from public.stripe_customers
    where stripe_customer_id = p_customer_id;
  if mapped_user_id is distinct from p_user_id then
    raise exception 'STRIPE_MAPPING_INVALID';
  end if;

  insert into public.subscriptions (
    user_id, provider_subscription_id, provider_customer_id,
    plan_type, amount_minor, currency, status, started_at,
    current_period_start, current_period_end, cancel_at_period_end, observed_at
  ) values (
    p_user_id, p_subscription_id, p_customer_id,
    p_plan_type, p_amount_minor, 'USD', p_status, p_started_at,
    p_period_start, p_period_end, p_cancel_at_period_end, coalesce(p_observed_at, now())
  )
  on conflict (provider_subscription_id) do update set
    user_id = excluded.user_id,
    provider_customer_id = excluded.provider_customer_id,
    plan_type = excluded.plan_type,
    amount_minor = excluded.amount_minor,
    status = excluded.status,
    started_at = excluded.started_at,
    current_period_start = excluded.current_period_start,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    observed_at = excluded.observed_at,
    updated_at = now()
  where public.subscriptions.user_id = excluded.user_id
    and public.subscriptions.provider_customer_id = excluded.provider_customer_id
    and public.subscriptions.observed_at <= excluded.observed_at;

  get diagnostics applied_count = row_count;
  if applied_count = 0 then
    select user_id, provider_customer_id, observed_at
      into existing_user_id, existing_customer_id, existing_observed_at
      from public.subscriptions
      where provider_subscription_id = p_subscription_id;
    if existing_user_id is distinct from p_user_id
      or existing_customer_id is distinct from p_customer_id then
      raise exception 'STRIPE_SUBSCRIPTION_OWNERSHIP_MISMATCH';
    end if;
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'applied', applied_count > 0,
    'stale', applied_count = 0
  );
end;
$$;

revoke all on function public.get_server_entitlements(uuid) from public, anon, authenticated;
revoke all on function public.reserve_server_download(uuid, text) from public, anon, authenticated;
revoke all on function public.finish_server_download(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.apply_stripe_subscription_event(text, text, uuid, text, text, text, integer, text, timestamptz, timestamptz, timestamptz, boolean, timestamptz) from public, anon, authenticated;

grant execute on function public.get_server_entitlements(uuid) to service_role;
grant execute on function public.reserve_server_download(uuid, text) to service_role;
grant execute on function public.finish_server_download(uuid, text, boolean) to service_role;
grant execute on function public.apply_stripe_subscription_event(text, text, uuid, text, text, text, integer, text, timestamptz, timestamptz, timestamptz, boolean, timestamptz) to service_role;
