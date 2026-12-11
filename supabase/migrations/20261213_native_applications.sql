-- Native TalentBridge applications: separate submissions from the personal opportunity tracker.
create table if not exists public.opportunity_submissions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  cover_letter text not null default '' check (char_length(cover_letter) <= 3000),
  status text not null default 'received' check (status in ('received','reviewing','shortlisted','interview','offered','rejected','withdrawn')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opportunity_id, candidate_id)
);
create index if not exists opportunity_submissions_creator_idx on public.opportunity_submissions(opportunity_id, submitted_at desc);
create index if not exists opportunity_submissions_candidate_idx on public.opportunity_submissions(candidate_id, submitted_at desc);
alter table public.opportunity_submissions enable row level security;

drop policy if exists "Candidates view own submissions" on public.opportunity_submissions;
create policy "Candidates view own submissions" on public.opportunity_submissions
for select to authenticated using (candidate_id = (select auth.uid()));

drop policy if exists "Opportunity creators view submissions" on public.opportunity_submissions;
create policy "Opportunity creators view submissions" on public.opportunity_submissions
for select to authenticated using (exists (
  select 1 from public.opportunities o
  where o.id = opportunity_submissions.opportunity_id
    and o.created_by = (select auth.uid())
));

drop policy if exists "Candidates submit to published opportunities" on public.opportunity_submissions;
create policy "Candidates submit to published opportunities" on public.opportunity_submissions
for insert to authenticated with check (
  candidate_id = (select auth.uid())
  and exists (
    select 1 from public.opportunities o
    where o.id = opportunity_submissions.opportunity_id
      and o.status = 'published'
      and o.created_by <> (select auth.uid())
      and (o.deadline is null or o.deadline >= now())
  )
);

drop policy if exists "Candidates withdraw own submissions" on public.opportunity_submissions;
create policy "Candidates withdraw own submissions" on public.opportunity_submissions
for update to authenticated using (candidate_id = (select auth.uid()))
with check (candidate_id = (select auth.uid()) and status = 'withdrawn');

drop policy if exists "Opportunity creators update submission review" on public.opportunity_submissions;
create policy "Opportunity creators update submission review" on public.opportunity_submissions
for update to authenticated using (exists (
  select 1 from public.opportunities o
  where o.id = opportunity_submissions.opportunity_id
    and o.created_by = (select auth.uid())
)) with check (exists (
  select 1 from public.opportunities o
  where o.id = opportunity_submissions.opportunity_id
    and o.created_by = (select auth.uid())
));

create or replace function public.guard_opportunity_submission()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare creator_id uuid;
begin
  select o.created_by into creator_id from public.opportunities o where o.id = old.opportunity_id;
  if auth.uid() = old.candidate_id then
    if new.candidate_id is distinct from old.candidate_id
      or new.opportunity_id is distinct from old.opportunity_id
      or new.cover_letter is distinct from old.cover_letter
      or new.submitted_at is distinct from old.submitted_at
      or new.status <> 'withdrawn' then
      raise exception 'Candidates may only withdraw their own application.';
    end if;
  elsif auth.uid() = creator_id then
    if new.candidate_id is distinct from old.candidate_id
      or new.opportunity_id is distinct from old.opportunity_id
      or new.cover_letter is distinct from old.cover_letter
      or new.submitted_at is distinct from old.submitted_at
      or new.status not in ('reviewing','shortlisted','interview','offered','rejected') then
      raise exception 'Opportunity creators may only update the review stage.';
    end if;
  else
    raise exception 'Not authorized to update this application.';
  end if;
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists guard_opportunity_submission_update on public.opportunity_submissions;
create trigger guard_opportunity_submission_update before update on public.opportunity_submissions
for each row execute function public.guard_opportunity_submission();
