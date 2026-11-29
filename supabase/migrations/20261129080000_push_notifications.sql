-- Push notifications for the Gift Calendar: one row per phone/browser that said yes.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
create policy "own subscriptions: read" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "own subscriptions: add" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy "own subscriptions: change" on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own subscriptions: remove" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- The signing keys the push service needs. No policies: only the service role (edge functions) can read it.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);
alter table public.push_config enable row level security;

-- Daily at 07:05 Lagos, five minutes after the email reminders.
select cron.schedule('bbd-daily-push', '5 6 * * *', $$select net.http_post(url := 'https://zstplraslhhkfyiapjdm.supabase.co/functions/v1/push-reminders', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)$$);
