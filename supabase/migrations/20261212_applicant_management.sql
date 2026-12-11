-- Applicant management and employer shortlisting
-- Run in Supabase SQL Editor after the existing TalentBridge migrations.

alter table public.applications
  add column if not exists employer_stage text not null default 'new',
  add column if not exists employer_notes text;

alter table public.applications
  drop constraint if exists applications_employer_stage_check;

alter table public.applications
  add constraint applications_employer_stage_check
  check (employer_stage in ('new', 'reviewing', 'shortlisted', 'interview', 'offered', 'rejected'));

alter table public.applications
  drop constraint if exists applications_employer_notes_length_check;

alter table public.applications
  add constraint applications_employer_notes_length_check
  check (employer_notes is null or char_length(employer_notes) <= 2000);

create index if not exists applications_opportunity_stage_idx
  on public.applications(opportunity_id, employer_stage, created_at desc);

-- Opportunity owners/creators can read submitted applications for their own listings.
drop policy if exists "Employers view applicants for own opportunities" on public.applications;
create policy "Employers view applicants for own opportunities"
on public.applications for select to authenticated
using (
  status <> 'saved'
  and exists (
    select 1
    from public.opportunities o
    left join public.organizations org on org.id = o.organization_id
    where o.id = applications.opportunity_id
      and (o.created_by = (select auth.uid()) or org.owner_id = (select auth.uid()))
  )
);

-- Only the listing creator or owning organization can change employer review fields.
drop policy if exists "Employers update review for own applicants" on public.applications;
create policy "Employers update review for own applicants"
on public.applications for update to authenticated
using (
  status <> 'saved'
  and exists (
    select 1
    from public.opportunities o
    left join public.organizations org on org.id = o.organization_id
    where o.id = applications.opportunity_id
      and (o.created_by = (select auth.uid()) or org.owner_id = (select auth.uid()))
  )
)
with check (
  exists (
    select 1
    from public.opportunities o
    left join public.organizations org on org.id = o.organization_id
    where o.id = applications.opportunity_id
      and (o.created_by = (select auth.uid()) or org.owner_id = (select auth.uid()))
  )
);

-- Keep candidate-owned tracking fields separate from employer review fields.
create or replace function public.guard_application_review_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_listing_manager boolean;
begin
  select exists (
    select 1
    from public.opportunities o
    left join public.organizations org on org.id = o.organization_id
    where o.id = old.opportunity_id
      and (o.created_by = (select auth.uid()) or org.owner_id = (select auth.uid()))
  ) into is_listing_manager;

  if is_listing_manager then
    if new.profile_id is distinct from old.profile_id
      or new.opportunity_id is distinct from old.opportunity_id
      or new.status is distinct from old.status
      or new.notes is distinct from old.notes
      or new.applied_at is distinct from old.applied_at then
      raise exception 'Employers may only update employer review fields.';
    end if;
  else
    if new.employer_stage is distinct from old.employer_stage
      or new.employer_notes is distinct from old.employer_notes then
      raise exception 'Only the opportunity owner can update employer review fields.';
    end if;
  end if;

  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists applications_guard_review_fields on public.applications;
create trigger applications_guard_review_fields
before update on public.applications
for each row execute function public.guard_application_review_fields();


-- An application is an explicit signal that the candidate is sharing their
-- profile with the organization handling that opportunity.
drop policy if exists "Employers view profiles of applicants" on public.profiles;
create policy "Employers view profiles of applicants"
on public.profiles for select to authenticated
using (
  exists (
    select 1
    from public.applications a
    join public.opportunities o on o.id = a.opportunity_id
    left join public.organizations org on org.id = o.organization_id
    where a.profile_id = profiles.id
      and a.status <> 'saved'
      and (o.created_by = (select auth.uid()) or org.owner_id = (select auth.uid()))
  )
);

drop policy if exists "Employers view skills of applicants" on public.talent_skills;
create policy "Employers view skills of applicants"
on public.talent_skills for select to authenticated
using (
  exists (
    select 1
    from public.applications a
    join public.opportunities o on o.id = a.opportunity_id
    left join public.organizations org on org.id = o.organization_id
    where a.profile_id = talent_skills.profile_id
      and a.status <> 'saved'
      and (o.created_by = (select auth.uid()) or org.owner_id = (select auth.uid()))
  )
);
