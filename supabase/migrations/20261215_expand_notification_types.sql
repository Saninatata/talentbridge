-- Allow notifications for native opportunity applications while preserving
-- the existing introduction notification types.
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'introduction_received',
    'introduction_accepted',
    'introduction_declined',
    'application_received',
    'application_status'
  ));
