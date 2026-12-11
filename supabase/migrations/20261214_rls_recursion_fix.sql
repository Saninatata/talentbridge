-- Break the RLS policy cycle between opportunities and opportunity_submissions.
-- SECURITY DEFINER helpers perform narrow boolean checks without re-entering RLS.
-- They expose no row data and always scope decisions to auth.uid().

create or replace function public.is_opportunity_creator(_opportunity_id uuid)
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
      and o.created_by = (select auth.uid())
  );
$$;

create or replace function public.has_opportunity_submission(_opportunity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.opportunity_submissions s
    where s.opportunity_id = _opportunity_id
      and s.candidate_id = (select auth.uid())
  );
$$;

create or replace function public.can_view_submitted_candidate(_candidate_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.opportunity_submissions s
    join public.opportunities o on o.id = s.opportunity_id
    where s.candidate_id = _candidate_id
      and o.created_by = (select auth.uid())
  );
$$;

revoke all on function public.is_opportunity_creator(uuid) from public;
revoke all on function public.has_opportunity_submission(uuid) from public;
revoke all on function public.can_view_submitted_candidate(uuid) from public;
grant execute on function public.is_opportunity_creator(uuid) to authenticated;
grant execute on function public.has_opportunity_submission(uuid) to authenticated;
grant execute on function public.can_view_submitted_candidate(uuid) to authenticated;

-- Opportunity visibility: the submission check no longer queries the
-- submissions table through its RLS policies.
drop policy if exists "Candidates view opportunities they applied to" on public.opportunities;
create policy "Candidates view opportunities they applied to"
on public.opportunities
for select to authenticated
using (public.has_opportunity_submission(id));

-- Creator checks on submissions no longer query opportunities through RLS.
drop policy if exists "Opportunity creators view submissions" on public.opportunity_submissions;
create policy "Opportunity creators view submissions"
on public.opportunity_submissions
for select to authenticated
using (public.is_opportunity_creator(opportunity_id));

drop policy if exists "Opportunity creators update submission review" on public.opportunity_submissions;
create policy "Opportunity creators update submission review"
on public.opportunity_submissions
for update to authenticated
using (public.is_opportunity_creator(opportunity_id))
with check (public.is_opportunity_creator(opportunity_id));

-- Profile and skill visibility for applicants uses one non-recursive helper.
drop policy if exists "Creators view submitted applicant profiles" on public.profiles;
create policy "Creators view submitted applicant profiles"
on public.profiles
for select to authenticated
using (public.can_view_submitted_candidate(id));

drop policy if exists "Creators view submitted applicant skills" on public.talent_skills;
create policy "Creators view submitted applicant skills"
on public.talent_skills
for select to authenticated
using (public.can_view_submitted_candidate(profile_id));
