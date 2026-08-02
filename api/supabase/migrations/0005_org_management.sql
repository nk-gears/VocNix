-- 001-org-management: schema additions (data-model.md)
alter table organizations add column suspended_prior_status text;

alter table subscriptions add column change_source text not null default 'self_service'
  check (change_source in ('self_service', 'super_admin_manual'));
