-- Private CV uploads for direct TalentBridge applications.
alter table public.opportunity_submissions
  add column if not exists resume_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('application-resumes', 'application-resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update
set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

create or replace function public.can_upload_application_resume(_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    split_part(_object_name, '/', 1) = (select auth.uid())::text
    and exists (
      select 1
      from public.opportunities o
      where o.id::text = split_part(_object_name, '/', 2)
        and o.status = 'published'
        and o.created_by <> (select auth.uid())
        and (o.deadline is null or o.deadline >= now())
    );
$$;

create or replace function public.can_access_application_resume(_object_name text)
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
    where s.opportunity_id::text = split_part(_object_name, '/', 2)
      and s.candidate_id::text = split_part(_object_name, '/', 1)
      and s.resume_path = _object_name
      and ((select auth.uid()) = s.candidate_id or (select auth.uid()) = o.created_by)
  );
$$;

revoke all on function public.can_upload_application_resume(text) from public;
revoke all on function public.can_access_application_resume(text) from public;
grant execute on function public.can_upload_application_resume(text) to authenticated;
grant execute on function public.can_access_application_resume(text) to authenticated;

drop policy if exists "Candidates upload own application resumes" on storage.objects;
create policy "Candidates upload own application resumes"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'application-resumes'
  and public.can_upload_application_resume(name)
);

drop policy if exists "Applicants and opportunity creators view submitted resumes" on storage.objects;
create policy "Applicants and opportunity creators view submitted resumes"
on storage.objects for select to authenticated
using (
  bucket_id = 'application-resumes'
  and public.can_access_application_resume(name)
);

drop policy if exists "Candidates remove unsubmitted application resumes" on storage.objects;
create policy "Candidates remove unsubmitted application resumes"
on storage.objects for delete to authenticated
using (
  bucket_id = 'application-resumes'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not public.can_access_application_resume(name)
);
