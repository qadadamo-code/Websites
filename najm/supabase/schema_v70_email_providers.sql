-- v70: SendGrid and Mailgun as the owner's own email senders, beside Resend.
alter table public.najm_connections drop constraint if exists najm_connections_kind_check;
alter table public.najm_connections add constraint najm_connections_kind_check
  check (kind = any (array['telegram','slack','stripe','github','resend','twilio','hubspot','odoo','gitlab','bitbucket','sendgrid','mailgun']));

-- a published site may send its sign-in codes through any of the owner's email senders
do $$
declare d text; nd text;
begin
  d := pg_get_functiondef('public.najm_connection_secret_slug(text,text,text)'::regprocedure);
  nd := replace(d, $x$p_kind not in ('resend', 'twilio')$x$, $x$p_kind not in ('resend', 'twilio', 'sendgrid', 'mailgun')$x$);
  if nd = d then raise exception 'v70: pattern not found'; end if;
  execute nd;
end $$;
