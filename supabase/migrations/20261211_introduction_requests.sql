-- TalentBridge: two-sided introduction requests
-- Run once in Supabase Dashboard > SQL Editor.
create policy "Recipients can view introduction requests"
on public.referrals for select to authenticated
using (referred_profile_id = (select auth.uid()));

create policy "Recipients can respond to introduction requests"
on public.referrals for update to authenticated
using (referred_profile_id = (select auth.uid()) and status = 'pending')
with check (referred_profile_id = (select auth.uid()) and status in ('accepted', 'declined'));

create index if not exists referrals_recipient_created_idx
on public.referrals(referred_profile_id, created_at desc);
