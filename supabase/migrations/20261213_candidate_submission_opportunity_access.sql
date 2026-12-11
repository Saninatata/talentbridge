-- Let a candidate continue to see the opportunity attached to their own submission,
-- even if the publisher later closes the listing.
drop policy if exists "Candidates view opportunities they applied to" on public.opportunities;
create policy "Candidates view opportunities they applied to" on public.opportunities
for select to authenticated using (exists (
  select 1 from public.opportunity_submissions s
  where s.opportunity_id = opportunities.id
    and s.candidate_id = (select auth.uid())
));
