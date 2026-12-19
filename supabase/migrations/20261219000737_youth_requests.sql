-- Preserve existing requests and restrict writes to verified server handlers.
alter table public.service_requests drop constraint service_requests_status_check;
alter table public.service_requests add constraint service_requests_status_check
 check(status in ('pending','in_progress','contacted','accepted','completed','declined'));
revoke all on public.service_requests, public.profiles, public.staff_service_assignments,
 public.services, public.service_activities, public.site_content from public, anon, authenticated;
grant select on public.services to anon, authenticated;
grant select,insert,update,delete on public.service_requests, public.profiles, public.services to service_role;
update public.services set active=false where active;
insert into public.services(title,description) values
 ('General service request','Tell us what you need, when you need it and how we can reach you. Our youth team will follow up to discuss what we can do.');
