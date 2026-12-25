-- v11: coupons, announcements, tracked QR links (tables applied 2026-12-10).
-- Functions still to apply: najm_redeem_coupon, najm_admin_update_user, najm_admin_delete_user,
-- najm_admin_project, najm_link_hit, najm_set_source (see admin page / account page / app/go).
-- 2026-12-10: all v11 functions applied except najm_admin_delete_user (needs the Auth admin API / service role key).
-- v12 (applied): najm_payments.months/coupon/stars, najm_coupons.percent, najm_coupon_check, najm_review_payment (packs, annual, coupon use),
-- najm_consume (low balance notice), najm_cron_expiry (reminder 3 days before a plan ends).

-- v12 (applied 2026-12-10): najm_admin_log (admin action log, admin-only RLS), najm_canned (saved support replies, 4 seeded),
-- rpc najm_admin_notify_users(p_users uuid[], p_title, p_body, p_link) -> bell notification to a user list + log row.

-- v13 (applied 2026-12-10): domains. najm_projects.domain (+unique index, guard trigger: only admins change it),
-- najm_payments.domain/project_id, table najm_domains (paid|active|failed), rpc najm_site_by_host (middleware),
-- rpc najm_admin_domain(p_domain, 'activate'|'fail'), najm_review_payment handles plan 'domain'.

-- v14 (applied 2026-12-10 as migration najm_v14_members): project members.
-- Table najm_members (project_id, owner, email, unique per project), functions najm_member_of,
-- najm_owns, najm_invite_member (paid owner, max 5), najm_payer, najm_consume_for (stars charged
-- to the owner), member policies on najm_projects / najm_messages / najm_versions, and trigger
-- najm_member_guard_t (a member may change only html, updated_at, building_since, model).

-- v15 (applied 2026-12-10 as migration najm_v15_project_folder): alter table najm_projects add column folder text;

-- v16 security (2026-12-10): table najm_pin_fails (RLS, no policies), najm_charge_site_s(p_secret, slug, cost)
-- replaces the anonymous najm_charge_site (now always returns false), najm_db returns {"error":"unauthorized"|"locked"}
-- instead of raising and locks a system after 10 wrong PINs in 15 minutes.

-- v17 (2026-12-10, applied through migrations najm_v17_brain_lessons_tables + najm_v17_lessons_functions):
--   najm_projects.brain jsonb (source links, real logo files, standing requirements), najm_records.scope,
--   najm_db_members (member PINs, RLS on, no policies), najm_lessons (shared vocabulary, admin-only RLS),
--   najm_learn(p_secret, p_items), najm_lessons_get(p_secret, p_limit).
--   najm_db with member PINs and private my_* collections: see schema_v17_db_roles.sql (run in the SQL editor).
