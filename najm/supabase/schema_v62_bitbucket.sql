-- NAJM v62: Bitbucket joins GitHub and GitLab for pushing and pulling a project's files.
alter table public.najm_connections drop constraint if exists najm_connections_kind_check;
alter table public.najm_connections add constraint najm_connections_kind_check check (kind in ('telegram', 'slack', 'stripe', 'github', 'resend', 'twilio', 'hubspot', 'odoo', 'gitlab', 'bitbucket'));
