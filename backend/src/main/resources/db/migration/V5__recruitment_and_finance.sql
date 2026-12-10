create table recruitment_opportunities (
 id uuid primary key, institution_id uuid not null, club_id uuid not null, title varchar(120) not null,
 description varchar(3000) not null, skills varchar(500) not null, eligibility varchar(500) not null,
 questions varchar(1500) not null, vacancies integer not null check(vacancies between 1 and 500),
 deadline timestamptz not null, created_at timestamptz not null default now(),
 foreign key(institution_id,club_id) references clubs(institution_id,id), unique(institution_id,id)
);
create table recruitment_applications (
 id uuid primary key, institution_id uuid not null, opportunity_id uuid not null, account_id uuid not null,
 answers varchar(4000) not null, status varchar(25) not null
 check(status in ('SUBMITTED','UNDER_REVIEW','SHORTLISTED','INTERVIEW_SCHEDULED','SELECTED','REJECTED','WITHDRAWN')),
 review_note varchar(1500), interview_at timestamptz, interview_location varchar(200), created_at timestamptz not null default now(),
 unique(opportunity_id,account_id),
 foreign key(institution_id,opportunity_id) references recruitment_opportunities(institution_id,id),
 foreign key(institution_id,account_id) references accounts(institution_id,id)
);
create table club_budgets (
 institution_id uuid not null, club_id uuid not null, year integer not null check(year between 2000 and 2200),
 allocation numeric(12,2) not null check(allocation>=0), primary key(club_id,year),
 foreign key(institution_id,club_id) references clubs(institution_id,id)
);
create table budget_requests (
 id uuid primary key, institution_id uuid not null, club_id uuid not null, event_id uuid,
 year integer not null, title varchar(140) not null, category varchar(60) not null,
 amount numeric(12,2) not null check(amount>0), status varchar(10) not null check(status in ('PENDING','APPROVED','REJECTED')),
 decision_note varchar(500), created_at timestamptz not null default now(),
 foreign key(club_id,year) references club_budgets(club_id,year),
 foreign key(institution_id,club_id) references clubs(institution_id,id),
 foreign key(institution_id,event_id) references events(institution_id,id)
);
create table club_expenses (
 id uuid primary key, request_id uuid not null references budget_requests(id), amount numeric(12,2) not null check(amount>0),
 description varchar(500) not null, spent_on date not null, recorded_at timestamptz not null default now()
);
