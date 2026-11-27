create or replace function public.apply_stripe_subscription_event(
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
    and public.subscriptions.observed_at < excluded.observed_at;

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
