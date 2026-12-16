-- Restrict changes to the shared skills catalogue to platform administrators.
-- Authenticated users retain read access; only admins may add catalogue entries.
drop policy if exists "Authenticated users can add skills" on public.skills;
drop policy if exists "Platform admins can add skills" on public.skills;

create policy "Platform admins can add skills"
on public.skills
for insert
to authenticated
with check (public.is_platform_admin());
