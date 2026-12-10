create index clubs_public_text on clubs using gin (to_tsvector('simple',name || ' ' || description || ' ' || category));
create index events_public_text on events using gin (to_tsvector('simple',title || ' ' || description || ' ' || category || ' ' || venue))
where status='PUBLISHED';
