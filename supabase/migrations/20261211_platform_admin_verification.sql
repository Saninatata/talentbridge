-- TalentBridge administrator verification workflow.
-- Admin membership is assigned only by a trusted project owner in the Supabase SQL Editor.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
-- Deliberately no client-facing SELECT/INSERT/UPDATE/DELETE policies.

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

drop policy if exists "Platform admins view organizations"
on public.organizations;
create policy "Platform admins view organizations"
on public.organizations
for select to authenticated
using ((select public.is_platform_admin()));

drop policy if exists "Platform admins view all verification requests"
on public.organization_verification_requests;
create policy "Platform admins view all verification requests"
on public.organization_verification_requests
for select to authenticated
using ((select public.is_platform_admin()));

create or replace function public.prevent_self_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and new.verification_status is distinct from old.verification_status
     and not (select public.is_platform_admin()) then
    raise exception 'Verification status can only be changed by TalentBridge administrators.';
  end if;
  return new;
end;
$$;

create or replace function public.review_organization_verification_request(
  p_request_id uuid,
  p_decision text,
  p_reviewer_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
begin
  if (select auth.uid()) is null
     or not (select public.is_platform_admin()) then
    raise exception 'Only authorized TalentBridge administrators can review verification requests.';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  update public.organization_verification_requests
  set status = p_decision,
      reviewer_notes = nullif(left(trim(coalesce(p_reviewer_notes, '')), 1000), ''),
      reviewed_at = now()
  where id = p_request_id
    and status = 'pending'
  returning organization_id into v_organization_id;

  if v_organization_id is null then
    raise exception 'This request does not exist or has already been reviewed.';
  end if;

  update public.organizations
  set verification_status = case
    when p_decision = 'approved' then 'verified'
    else 'rejected'
  end
  where id = v_organization_id;
end;
$$;

revoke all on function public.review_organization_verification_request(uuid, text, text) from public, anon;
grant execute on function public.review_organization_verification_request(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
