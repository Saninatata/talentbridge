-- Notify opportunity creators when a candidate applies, and candidates when review stages change.
alter table public.notifications
  add column if not exists opportunity_submission_id uuid
  references public.opportunity_submissions(id) on delete cascade;

create index if not exists notifications_submission_idx
  on public.notifications(opportunity_submission_id)
  where opportunity_submission_id is not null;

create or replace function public.notify_opportunity_submission_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator uuid;
  role_title text;
begin
  select o.created_by, o.title into creator, role_title
  from public.opportunities o
  where o.id = new.opportunity_id;

  if creator is not null and creator <> new.candidate_id then
    insert into public.notifications
      (user_id, referral_id, opportunity_submission_id, type, title, body)
    values
      (creator, null, new.id, 'application_received',
       'New application received',
       'A candidate submitted an application for ' || coalesce(role_title, 'your opportunity') || '.');
  end if;
  return new;
end;
$$;

drop trigger if exists notify_opportunity_submission_created on public.opportunity_submissions;
create trigger notify_opportunity_submission_created
after insert on public.opportunity_submissions
for each row execute function public.notify_opportunity_submission_created();

create or replace function public.notify_opportunity_submission_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_title text;
  stage_title text;
  stage_message text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status not in ('reviewing', 'shortlisted', 'interview', 'offered', 'rejected') then
    return new;
  end if;

  select o.title into role_title
  from public.opportunities o
  where o.id = new.opportunity_id;

  stage_title := case new.status
    when 'reviewing' then 'Application under review'
    when 'shortlisted' then 'You have been shortlisted'
    when 'interview' then 'Interview stage reached'
    when 'offered' then 'An offer has been made'
    when 'rejected' then 'Application update'
    else 'Application status updated'
  end;

  stage_message := case new.status
    when 'reviewing' then 'Your application for ' || coalesce(role_title, 'an opportunity') || ' is now under review.'
    when 'shortlisted' then 'Your application for ' || coalesce(role_title, 'an opportunity') || ' has been shortlisted.'
    when 'interview' then 'Your application for ' || coalesce(role_title, 'an opportunity') || ' has moved to the interview stage.'
    when 'offered' then 'The opportunity creator has updated your application for ' || coalesce(role_title, 'an opportunity') || ' to offer.'
    when 'rejected' then 'The opportunity creator has updated the status of your application for ' || coalesce(role_title, 'an opportunity') || '.'
    else 'Your application status has changed.'
  end;

  insert into public.notifications
    (user_id, referral_id, opportunity_submission_id, type, title, body)
  values
    (new.candidate_id, null, new.id, 'application_status',
     stage_title, stage_message);

  return new;
end;
$$;

drop trigger if exists notify_opportunity_submission_status on public.opportunity_submissions;
create trigger notify_opportunity_submission_status
after update of status on public.opportunity_submissions
for each row execute function public.notify_opportunity_submission_status();
