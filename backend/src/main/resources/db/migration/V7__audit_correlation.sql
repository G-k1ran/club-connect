alter table audit_logs add column request_id varchar(36);
create index audit_logs_by_institution on audit_logs(institution_id,created_at desc);
