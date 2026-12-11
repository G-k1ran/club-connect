alter table clubs add column logo_data bytea;
alter table clubs add column logo_mime varchar(40);
alter table clubs add constraint clubs_logo_pair check ((logo_data is null) = (logo_mime is null));
