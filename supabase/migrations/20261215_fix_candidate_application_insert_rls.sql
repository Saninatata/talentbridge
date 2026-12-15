-- Fix candidate application inserts without querying opportunities through RLS.
-- The helper returns only a boolean and enforces the candidate, publication,
-- ownership and deadline checks using the authenticated user's identity.

create or replace function public.can_submit_to_opportunity(_opportunity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.opportunities o
    where o.id = _opportunity_id
      and o.status = 'published'
      and o.created_by <> (select auth.uid())
      and (o.deadline is null or o.deadline >= now())
      and (select auth.uid()) is not null
  );
$$;

revoke all on function public.can_submit_to_opportunity(uuid) from public;
grant execute on function public.can_submit_to_opportunity(uuid) to authenticated;

drop policy if exists "Candidates submit to published opportunities"
  on public.opportunity_submissions;

create policy "Candidates submit to published opportunities"
on public.opportunity_submissions
for insert
to authenticated
with check (
  candidate_id = (select auth.uid())
  and public.can_submit_to_opportunity(opportunity_id)
);
