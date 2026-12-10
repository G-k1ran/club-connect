create table file_metadata (
 id uuid primary key, institution_id uuid not null, owner_id uuid not null, target_id uuid not null,
 kind varchar(25) not null check(kind in ('RESUME','RECEIPT','AVATAR','CLUB_LOGO','CLUB_COVER','EVENT_BANNER')),
 mime varchar(40) not null, bytes integer not null check(bytes between 1 and 5242880),
 created_at timestamptz not null default now(),
 foreign key(institution_id,owner_id) references accounts(institution_id,id),
 unique(kind,target_id)
);
