-- Email the link owner when someone adds their dates through their "Add your dates" link.
-- The trigger asks the reminders function to send it; notified_at makes sure it only goes once.
alter table public.shared_dates add column if not exists notified_at timestamptz;

create or replace function public.notify_shared_dates()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://zstplraslhhkfyiapjdm.supabase.co/functions/v1/reminders',
    body := jsonb_build_object('shared', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb
  );
  return new;
exception when others then
  return new; -- never block the friend's submission because of email
end $$;

drop trigger if exists shared_dates_notify on public.shared_dates;
create trigger shared_dates_notify after insert on public.shared_dates
  for each row execute function public.notify_shared_dates();
