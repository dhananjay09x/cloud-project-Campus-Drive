create table public.vaults (
 id uuid primary key,
 revision integer not null default 0,
 data jsonb not null
);
alter table public.vaults enable row level security;
revoke all on public.vaults from anon, authenticated;
grant select,insert,update on public.vaults to service_role;
insert into storage.buckets(id,name,public) values ('campus','campus',false);
