-- TalentBridge initial schema
-- Run this file in Supabase Dashboard > SQL Editor > New query.
-- RLS is enabled on all user-facing tables. Never expose service-role credentials in the frontend.

create extension if not exists pgcrypto;

create type public.profile_visibility as enum ('private', 'discoverable');
create type public.application_status as enum ('saved', 'applied', 'screening', 'interview', 'offered', 'rejected', 'withdrawn');
create type public.opportunity_status as enum ('draft', 'published', 'closed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  headline text,
  bio text,
  location text,
  portfolio_url text,
  linkedin_url text,
  github_url text,
  visibility public.profile_visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.talent_skills (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  proficiency text check (proficiency in ('beginner', 'intermediate', 'advanced', 'expert')),
  years_experience numeric(4,1) check (years_experience is null or years_experience >= 0),
  primary key (profile_id, skill_id)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  website_url text,
  description text,
  created_at timestamptz not null default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  opportunity_type text not null default 'job',
  location text,
  is_remote boolean not null default false,
  eligibility_notes text,
  required_education text,
  minimum_experience numeric(4,1) check (minimum_experience is null or minimum_experience >= 0),
  application_url text,
  deadline timestamptz,
  status public.opportunity_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.opportunity_skills (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  is_required boolean not null default true,
  primary key (opportunity_id, skill_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  score numeric(5,2) not null check (score >= 0 and score <= 100),
  explanation jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (profile_id, opportunity_id)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  status public.application_status not null default 'saved',
  notes text,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, opportunity_id)
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_profile_id uuid references public.profiles(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'submitted', 'accepted', 'declined', 'cancelled')),
  notes text,
  created_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index opportunities_status_deadline_idx on public.opportunities(status, deadline);
create index matches_profile_score_idx on public.matches(profile_id, score desc);
create index applications_profile_created_idx on public.applications(profile_id, created_at desc);
create index activity_logs_user_created_idx on public.activity_logs(user_id, created_at desc);

-- Create a profile row automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- RLS policies
alter table public.profiles enable row level security;
alter table public.skills enable row level security;
alter table public.talent_skills enable row level security;
alter table public.organizations enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_skills enable row level security;
alter table public.matches enable row level security;
alter table public.applications enable row level security;
alter table public.referrals enable row level security;
alter table public.activity_logs enable row level security;

-- Profiles: owners manage their own profile; discoverable profiles are visible to signed-in users.
create policy "Users can view discoverable profiles"
on public.profiles for select to authenticated
using (visibility = 'discoverable' or id = (select auth.uid()));
create policy "Users can insert own profile"
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));
create policy "Users can update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Skills are a shared catalogue.
create policy "Authenticated users can view skills"
on public.skills for select to authenticated using (true);
create policy "Authenticated users can add skills"
on public.skills for insert to authenticated with check (true);

-- Talent skill links follow profile visibility and ownership.
create policy "View skills on visible profiles"
on public.talent_skills for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = profile_id and (p.visibility = 'discoverable' or p.id = (select auth.uid()))
));
create policy "Manage own talent skills"
on public.talent_skills for all to authenticated
using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));

-- Organization owners manage their organizations.
create policy "View organizations"
on public.organizations for select to authenticated using (true);
create policy "Owners create organizations"
on public.organizations for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners update organizations"
on public.organizations for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
create policy "Owners delete organizations"
on public.organizations for delete to authenticated using (owner_id = (select auth.uid()));

-- Published opportunities are visible to signed-in users; creators manage their own.
create policy "View published opportunities or own drafts"
on public.opportunities for select to authenticated
using (status = 'published' or created_by = (select auth.uid()));
create policy "Creators insert opportunities"
on public.opportunities for insert to authenticated with check (created_by = (select auth.uid()));
create policy "Creators update opportunities"
on public.opportunities for update to authenticated
using (created_by = (select auth.uid()))
with check (created_by = (select auth.uid()));
create policy "Creators delete opportunities"
on public.opportunities for delete to authenticated using (created_by = (select auth.uid()));

create policy "View skills for visible opportunities"
on public.opportunity_skills for select to authenticated
using (exists (
  select 1 from public.opportunities o
  where o.id = opportunity_id and (o.status = 'published' or o.created_by = (select auth.uid()))
));
create policy "Opportunity creators manage required skills"
on public.opportunity_skills for all to authenticated
using (exists (select 1 from public.opportunities o where o.id = opportunity_id and o.created_by = (select auth.uid())))
with check (exists (select 1 from public.opportunities o where o.id = opportunity_id and o.created_by = (select auth.uid())));

-- Matching records and application tracking are private to the candidate.
create policy "Users view own matches"
on public.matches for select to authenticated using (profile_id = (select auth.uid()));
create policy "Users manage own applications"
on public.applications for all to authenticated
using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));

-- Referral records are visible only to the referrer.
create policy "Referrers view own referrals"
on public.referrals for select to authenticated using (referrer_id = (select auth.uid()));
create policy "Referrers create own referrals"
on public.referrals for insert to authenticated with check (referrer_id = (select auth.uid()));
create policy "Referrers update own referrals"
on public.referrals for update to authenticated
using (referrer_id = (select auth.uid()))
with check (referrer_id = (select auth.uid()));

create policy "Users view own activity"
on public.activity_logs for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add own activity"
on public.activity_logs for insert to authenticated with check (user_id = (select auth.uid()));
