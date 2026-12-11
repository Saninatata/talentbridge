-- Consent-based private messages for accepted introductions.
create table if not exists public.referral_messages (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.referrals(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists referral_messages_thread_created_idx
  on public.referral_messages(referral_id, created_at);

alter table public.referral_messages enable row level security;

create policy "Participants view messages in accepted introductions"
on public.referral_messages for select to authenticated
using (
  exists (
    select 1 from public.referrals r
    where r.id = referral_id
      and r.status = 'accepted'
      and (r.referrer_id = (select auth.uid()) or r.referred_profile_id = (select auth.uid()))
  )
);

create policy "Participants send messages in accepted introductions"
on public.referral_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.referrals r
    where r.id = referral_id
      and r.status = 'accepted'
      and (r.referrer_id = (select auth.uid()) or r.referred_profile_id = (select auth.uid()))
  )
);
