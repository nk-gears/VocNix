-- 010-admin-event-moderation: Super Admin per-event pause (abuse prevention),
-- independent of the Tenant-Admin-driven upcoming/live/ended lifecycle.
alter table events add column admin_paused boolean not null default false;
