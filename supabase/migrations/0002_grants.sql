-- Let logged-in users use the tables. RLS (from 0001) still limits them to
-- their own rows. The anon role (not logged in) gets nothing.
--
-- Two layers of security in Postgres:
--   1. GRANT: may this role touch this table at all?
--   2. RLS policy: which rows of it?
-- Both have to say yes.

grant select, insert, update, delete
  on all tables in schema public
  to authenticated;

-- Tables created later get the same grants automatically.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
