create table artists(id uuid primary key default gen_random_uuid(),name text not null,bio text,photo_path text,created_at timestamptz default now());
create unique index artists_name_ci on artists(lower(name));
create table albums(id uuid primary key default gen_random_uuid(),title text not null,artist_id uuid references artists on delete cascade,cover_path text,release_date date,created_at timestamptz default now());
create table tracks(id uuid primary key default gen_random_uuid(),title text not null,artist_id uuid references artists on delete set null,album_id uuid references albums on delete set null,genre text,description text,release_date date,audio_path text not null,cover_path text,downloadable boolean default false,hidden boolean default false,created_at timestamptz default now());
create table admins(user_id uuid primary key references auth.users on delete cascade);
create function is_admin() returns boolean language sql security definer stable set search_path=public as $$ select exists(select 1 from admins where user_id=auth.uid()) $$;
alter table artists enable row level security;alter table albums enable row level security;alter table tracks enable row level security;alter table admins enable row level security;
create policy "leer artistas" on artists for select using(true);create policy "admin artistas" on artists for all using(is_admin()) with check(is_admin());
create policy "leer albumes" on albums for select using(true);create policy "admin albumes" on albums for all using(is_admin()) with check(is_admin());
create policy "leer canciones" on tracks for select using(not hidden or is_admin());create policy "admin canciones" on tracks for all using(is_admin()) with check(is_admin());
create policy "leer propio admin" on admins for select using(user_id=auth.uid());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('audio','audio',true,52428800,array['audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/flac']),
('covers','covers',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy "admin storage" on storage.objects for all using(bucket_id in('audio','covers') and is_admin()) with check(bucket_id in('audio','covers') and is_admin());
