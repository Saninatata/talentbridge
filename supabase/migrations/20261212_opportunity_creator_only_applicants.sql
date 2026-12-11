-- Restrict applicant management strictly to the creator of each opportunity.
-- Organization ownership alone does not grant access to another member's listing.
-- Run in Supabase SQL Editor.

drop policy if exists "Employers view applicants for own opportunities" on public.applications;
create policy "Opportunity creators view applicants"
on public.applications for select to authenticated
using (
  status <> 'saved'
  and exists (
    select 1 from public.opportunities o
    where o.id = applications.opportunity_id
      and o.created_by = (select auth.uid())
  )
);

drop policy if exists "Employers update review for own applicants" on public.applications;
drop policy if exists "Opportunity creators update applicant reviews" on public.applications;
create policy "Opportunity creators update applicant reviews"
on public.applications for update to authenticated
using (
  status <> 'saved'
  and exists (
    select 1 from public.opportunities o
    where o.id = applications.opportunity_id
      and o.created_by = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.opportunities o
    where o.id = applications.opportunity_id
      and o.created_by = (select auth.uid())
  )
);

drop policy if exists "Employers view profiles of applicants" on public.profiles;
create policy "Opportunity creators view applicant profiles"
on public.profiles for select to authenticated
using (
  exists (
    select 1
    from public.applications a
    join public.opportunities o on o.id = a.opportunity_id
    where a.profile_id = profiles.id
      and a.status <> 'saved'
      and o.created_by = (select auth.uid())
  )
);

drop policy if exists "Employers view skills of applicants" on public.talent_skills;
create policy "Opportunity creators view applicant skills"
on public.talent_skills for select to authenticated
using (
  exists (
    select 1
    from public.applications a
    join public.opportunities o on o.id = a.opportunity_id
    where a.profile_id = talent_skills.profile_id
      and a.status <> 'saved'
      and o.created_by = (select auth.uid())
  )
);

create or replace function public.guard_application_review_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_opportunity_creator boolean;
begin
  select exists (
    select 1 from public.opportunities o
    where o.id = old.opportunity_id
      and o.created_by = (select auth.uid())
  ) into is_opportunity_creator;

  if is_opportunity_creator then
    if new.profile_id is distinct from old.profile_id
      or new.opportunity_id is distinct from old.opportunity_id
      or new.status is distinct from old.status
      or new.notes is distinct from old.notes
      or new.applied_at is distinct from old.applied_at then
      raise exception 'Opportunity creators may only update employer review fields.';
    end if;
  else
    if new.employer_stage is distinct from old.employer_stage
      or new.employer_notes is distinct from old.employer_notes then
      raise exception 'Only the opportunity creator can update applicant review fields.';
    end if;

    if new.status not in ('saved', 'applied', 'withdrawn') then
      raise exception 'Candidates may only set their status to saved, applied, or withdrawn.';
    end if;
  end if;

  new.updated_at = now();
  return new;
end;
$$;
