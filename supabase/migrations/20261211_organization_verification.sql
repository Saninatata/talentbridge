-- Organization verification requests. Approval is restricted to trusted administrators.
alter table public.organizations
  add column if not exists verification_status text not null default 'unverified'
  check (verification_status in ('unverified', 'pending', 'verified', 'rejected'));

create table if not exists public.organization_verification_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  official_website_url text,
  public_registry_url text,
  organization_email text,
  requester_role text not null,
  explanation text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewer_notes text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists org_verification_requests_owner_idx
  on public.organization_verification_requests(requester_id, created_at desc);
create unique index if not exists one_pending_verification_request_per_org
  on public.organization_verification_requests(organization_id)
  where status = 'pending';

alter table public.organization_verification_requests enable row level security;

create policy "Organization owners view their verification requests"
on public.organization_verification_requests for select to authenticated
using (
  requester_id = (select auth.uid())
  and exists (
    select 1 from public.organizations o
    where o.id = organization_id and o.owner_id = (select auth.uid())
  )
);

create policy "Organization owners submit verification requests"
on public.organization_verification_requests for insert to authenticated
with check (
  requester_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.organizations o
    where o.id = organization_id and o.owner_id = (select auth.uid())
  )
);

-- Owners may edit ordinary organization details, but cannot self-assign verification.
create or replace function public.prevent_self_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and new.verification_status is distinct from old.verification_status then
    raise exception 'Verification status can only be changed by TalentBridge administrators.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_organization_verification_status on public.organizations;
create trigger protect_organization_verification_status
before update of verification_status on public.organizations
for each row execute function public.prevent_self_verification();
