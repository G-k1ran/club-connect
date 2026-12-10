create table attendance_sessions (
 id uuid primary key, event_id uuid not null references events(id), opened_by uuid not null references accounts(id),
 opened_at timestamptz not null default now(), closed_at timestamptz
);
create unique index one_open_attendance_session on attendance_sessions(event_id) where closed_at is null;
create table attendance_records (
 event_id uuid not null, account_id uuid not null, session_id uuid not null references attendance_sessions(id),
 method varchar(8) not null check (method in ('QR','MANUAL')), checked_in_at timestamptz not null default now(),
 primary key(event_id,account_id), foreign key(event_id,account_id) references registrations(event_id,account_id)
);
create table point_transactions (
 event_id uuid not null, account_id uuid not null, points integer not null check(points > 0),
 created_at timestamptz not null default now(), primary key(event_id,account_id),
 foreign key(event_id,account_id) references attendance_records(event_id,account_id)
);
create table certificates (
 id uuid primary key, event_id uuid not null, account_id uuid not null, issued_at timestamptz not null default now(),
 revoked_at timestamptz, sha256 varchar(64), document bytea,
 unique(event_id,account_id), foreign key(event_id,account_id) references attendance_records(event_id,account_id)
);
create table certificate_downloads (
 id bigint generated always as identity primary key, certificate_id uuid not null references certificates(id),
 account_id uuid not null references accounts(id), downloaded_at timestamptz not null default now()
);
