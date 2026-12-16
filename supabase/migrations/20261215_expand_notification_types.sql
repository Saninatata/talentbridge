-- Allow all currently supported notification types, including message notifications.
-- Keep this list aligned with the types emitted by database triggers and app workflows.
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'introduction_received',
    'introduction_accepted',
    'introduction_declined',
    'message_received',
    'application_received',
    'application_status'
  ));
