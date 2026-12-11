-- Keep candidate-controlled tracker actions separate from employer decisions.
-- Run in Supabase SQL Editor after the applicant management migration.

-- Preserve existing employer progress before normalizing candidate-owned statuses.
update public.applications
set employer_stage = case status
  when 'screening' then 'reviewing'
  when 'interview' then 'interview'
  when 'offered' then 'offered'
  when 'rejected' then 'rejected'
  else employer_stage
end,
status = case
  when status in ('screening', 'interview', 'offered', 'rejected') then 'applied'
  else status
end
where status in ('screening', 'interview', 'offered', 'rejected');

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

    if new.status not in ('saved', 'applied', 'withdrawn') then
      raise exception 'Candidates may only set their status to saved, applied, or withdrawn. Employer review stages are controlled by the organization.';
    end if;
  end if;

  new.updated_at = now();
  return new;
end;
$$;
