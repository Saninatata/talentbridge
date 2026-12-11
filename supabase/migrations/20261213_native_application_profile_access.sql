-- Allow an opportunity creator to read the submitted candidate's profile and skills.
drop policy if exists "Creators view submitted applicant profiles" on public.profiles;
create policy "Creators view submitted applicant profiles" on public.profiles
for select to authenticated using (exists (
  select 1 from public.opportunity_submissions s
  join public.opportunities o on o.id = s.opportunity_id
  where s.candidate_id = profiles.id and o.created_by = (select auth.uid())
));
drop policy if exists "Creators view submitted applicant skills" on public.talent_skills;
create policy "Creators view submitted applicant skills" on public.talent_skills
for select to authenticated using (exists (
  select 1 from public.opportunity_submissions s
  join public.opportunities o on o.id = s.opportunity_id
  where s.candidate_id = talent_skills.profile_id and o.created_by = (select auth.uid())
));
