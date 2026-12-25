-- NAJM v60: Odoo joins the services an owner connects with their own account (leads in Odoo CRM from automations).
alter table public.najm_connections drop constraint if exists najm_connections_kind_check;
alter table public.najm_connections add constraint najm_connections_kind_check check (kind in ('telegram', 'slack', 'stripe', 'github', 'resend', 'twilio', 'hubspot', 'odoo'));
