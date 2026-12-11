-- In-app notifications for consent-based introduction requests.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  referral_id uuid references public.referrals(id) on delete cascade,
  type text not null check (type in ('introduction_received', 'introduction_accepted', 'introduction_declined')),
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications(user_id, created_at desc) where read_at is null;

alter table public.notifications enable row level security;

create policy "Users view their own notifications"
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users mark their own notifications read"
on public.notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create or replace function public.notify_introduction_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient_name text;
begin
  if tg_op = 'INSERT' then
    if new.referred_profile_id is not null then
      select coalesce(nullif(p.full_name, ''), 'A TalentBridge member')
      into recipient_name
      from public.profiles p
      where p.id = new.referrer_id;

      insert into public.notifications(user_id, referral_id, type, title, body)
      values (
        new.referred_profile_id,
        new.id,
        'introduction_received',
        'New introduction request',
        coalesce(recipient_name, 'A TalentBridge member') || ' sent you an introduction request.'
      );
    end if;
    return new;
  end if;

  if old.status = 'pending' and new.status in ('accepted', 'declined')
     and new.referrer_id is not null then
    insert into public.notifications(user_id, referral_id, type, title, body)
    values (
      new.referrer_id,
      new.id,
      case when new.status = 'accepted' then 'introduction_accepted' else 'introduction_declined' end,
      case when new.status = 'accepted' then 'Introduction accepted' else 'Introduction declined' end,
      case when new.status = 'accepted'
        then 'Your introduction request was accepted. You can now message the recipient.'
        else 'Your introduction request was declined.'
      end
    );
  end if;
  return new;
end;
$$;

drop trigger if exists on_introduction_created_notify on public.referrals;
create trigger on_introduction_created_notify
after insert on public.referrals
for each row execute function public.notify_introduction_event();

drop trigger if exists on_introduction_status_notify on public.referrals;
create trigger on_introduction_status_notify
after update of status on public.referrals
for each row execute function public.notify_introduction_event();

-- Realtime allows the bell to update while the dashboard is open.
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
