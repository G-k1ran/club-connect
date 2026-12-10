create table institutions (
 id uuid primary key, slug varchar(60) not null unique, name varchar(150) not null,
 email_domain varchar(120), created_at timestamptz not null default now()
);
create table accounts (
 id uuid primary key, institution_id uuid not null references institutions(id), email varchar(254) not null unique,
 display_name varchar(120) not null, password_hash varchar(100) not null,
 role varchar(32) not null check(role in ('STUDENT','CLUB_HEAD','FACULTY_COORDINATOR','SUPER_ADMIN')),
 enabled boolean not null default true, verified boolean not null default false, created_at timestamptz not null default now(),
 unique (institution_id,id)
);
create table student_profiles (
 account_id uuid primary key references accounts(id), department varchar(100), interests varchar(500)
);
create table action_tokens (
 digest char(64) primary key, account_id uuid not null references accounts(id),
 purpose varchar(12) not null check(purpose in ('VERIFY','RESET')), expires_at timestamptz not null
);
create index action_tokens_expiry on action_tokens(expires_at);
create table auth_sessions (
 id uuid primary key, account_id uuid not null references accounts(id), refresh_digest char(64) not null unique,
 expires_at timestamptz not null, revoked_at timestamptz, last_used_at timestamptz not null default now()
);
create index auth_sessions_by_account on auth_sessions(account_id);
create table clubs (
 id uuid primary key, institution_id uuid not null references institutions(id), name varchar(120) not null,
 description varchar(2000) not null, category varchar(50) not null, featured boolean not null default false,
 created_at timestamptz not null default now(), unique(institution_id,id), unique(institution_id,name)
);
create table club_assignments (
 institution_id uuid not null, club_id uuid not null, account_id uuid not null,
 primary key(club_id,account_id),
 foreign key(institution_id,club_id) references clubs(institution_id,id),
 foreign key(institution_id,account_id) references accounts(institution_id,id)
);
create table memberships (
 institution_id uuid not null, club_id uuid not null, account_id uuid not null, status varchar(16) not null
 check(status in ('PENDING','JOINED','REJECTED')), created_at timestamptz not null default now(),
 primary key(club_id,account_id),
 foreign key(institution_id,club_id) references clubs(institution_id,id),
 foreign key(institution_id,account_id) references accounts(institution_id,id)
);
create table events (
 id uuid primary key, institution_id uuid not null, club_id uuid not null,
 title varchar(150) not null, description varchar(4000) not null, venue varchar(160) not null,
 category varchar(60) not null, starts_at timestamptz not null, ends_at timestamptz not null,
 deadline timestamptz not null, capacity integer not null check(capacity > 0),
 points integer not null default 0 check(points >= 0), certificate boolean not null default false,
 status varchar(20) not null check(status in ('DRAFT','PENDING_APPROVAL','APPROVED','PUBLISHED','ONGOING','COMPLETED','REJECTED','CANCELLED')),
 decision_note varchar(500), created_at timestamptz not null default now(),
 foreign key(institution_id,club_id) references clubs(institution_id,id),
 unique(institution_id,id), check(ends_at > starts_at), check(deadline <= starts_at)
);
create index events_public_schedule on events(institution_id,status,starts_at);
create table registrations (
 institution_id uuid not null, event_id uuid not null, account_id uuid not null,
 status varchar(12) not null check(status in ('REGISTERED','WAITLISTED','CANCELLED')),
 created_at timestamptz not null default now(), primary key(event_id,account_id),
 foreign key(institution_id,event_id) references events(institution_id,id),
 foreign key(institution_id,account_id) references accounts(institution_id,id)
);
create index registrations_event_queue on registrations(event_id,status,created_at,account_id);
create table notifications (
 id uuid primary key, account_id uuid not null references accounts(id),
 message varchar(500) not null, created_at timestamptz not null default now(), read_at timestamptz
);
create index notifications_account_history on notifications(account_id,created_at desc);
create table audit_logs (
 id uuid primary key, institution_id uuid not null references institutions(id), actor_id uuid not null references accounts(id),
 action varchar(80) not null, target_id uuid not null, detail varchar(500), created_at timestamptz not null default now()
);
