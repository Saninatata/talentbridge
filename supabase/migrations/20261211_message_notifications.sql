-- Notify the other participant when a new message is sent in an accepted introduction.
-- Existing notifications and messages are preserved.
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in ('introduction_received', 'introduction_accepted', 'introduction_declined', 'message_received'));

create or replace function public.notify_referral_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient_id uuid;
  sender_name text;
begin
  select
    case
      when new.sender_id = r.referrer_id then r.referred_profile_id
      when new.sender_id = r.referred_profile_id then r.referrer_id
      else null
    end
  into recipient_id
  from public.referrals r
  where r.id = new.referral_id
    and r.status = 'accepted';

  if recipient_id is not null and recipient_id <> new.sender_id then
    select coalesce(nullif(p.full_name, ''), 'A TalentBridge member')
      into sender_name
    from public.profiles p
    where p.id = new.sender_id;

    insert into public.notifications(user_id, referral_id, type, title, body)
    values (
      recipient_id,
      new.referral_id,
      'message_received',
      'New message',
      coalesce(sender_name, 'A TalentBridge member') || ' sent you a message.'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_referral_message_notify on public.referral_messages;
create trigger on_referral_message_notify
after insert on public.referral_messages
for each row execute function public.notify_referral_message();
