create table event_feedback (
 event_id uuid not null, account_id uuid not null, anonymous boolean not null,
 rating integer not null check(rating between 1 and 5), organization integer not null check(organization between 1 and 5),
 quality integer not null check(quality between 1 and 5), venue integer not null check(venue between 1 and 5),
 comment varchar(2000), suggestions varchar(2000), created_at timestamptz not null default now(),
 primary key(event_id,account_id), foreign key(event_id,account_id) references attendance_records(event_id,account_id)
);
create table discussion_posts (
 id uuid primary key, institution_id uuid not null, club_id uuid not null, author_id uuid not null,
 title varchar(140) not null, body varchar(4000) not null, pinned boolean not null default false,
 public boolean not null default false, hidden boolean not null default false, created_at timestamptz not null default now(),
 foreign key(institution_id,club_id) references clubs(institution_id,id),
 foreign key(institution_id,author_id) references accounts(institution_id,id)
);
create index discussion_club_timeline on discussion_posts(club_id,pinned desc,created_at desc) where not hidden;
create table discussion_comments (
 id uuid primary key, post_id uuid not null references discussion_posts(id), author_id uuid not null references accounts(id),
 body varchar(2000) not null, created_at timestamptz not null default now()
);
create table discussion_reactions (
 post_id uuid not null references discussion_posts(id), account_id uuid not null references accounts(id), primary key(post_id,account_id)
);
create table discussion_reports (
 post_id uuid not null references discussion_posts(id), account_id uuid not null references accounts(id),
 reason varchar(500) not null, resolved_at timestamptz, created_at timestamptz not null default now(),
 primary key(post_id,account_id)
);
