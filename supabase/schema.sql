-- Skema Supabase untuk Dasbor Sentimen. Jalankan di SQL Editor (aman dijalankan ulang untuk bagian grant/policy).
-- Prinsip: pengunjung hanya boleh MENAMBAH data. Tidak ada teks tweet yang disimpan.

create table if not exists public.prediksi (
  id uuid primary key default gen_random_uuid(),
  label text not null check (label in ('positif','negatif','ragu')),
  skor real not null check (skor between -50 and 50),
  keyakinan real not null check (keyakinan between 0 and 1),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.umpan_balik (
  id bigint generated always as identity primary key,
  prediksi_id uuid not null references public.prediksi(id) on delete cascade,
  benar boolean not null,
  dibuat_pada timestamptz not null default now()
);

alter table public.prediksi enable row level security;
alter table public.umpan_balik enable row level security;

-- Hanya INSERT yang diberikan ke pengunjung (cabut semua hak lain, lalu beri INSERT)
revoke all on public.prediksi from anon, authenticated;
revoke all on public.umpan_balik from anon, authenticated;
grant insert on public.prediksi to anon, authenticated;
grant insert on public.umpan_balik to anon, authenticated;

drop policy if exists "insert prediksi" on public.prediksi;
create policy "insert prediksi" on public.prediksi
  for insert to anon, authenticated with check (true);

drop policy if exists "insert umpan balik" on public.umpan_balik;
create policy "insert umpan balik" on public.umpan_balik
  for insert to anon, authenticated with check (true);

-- Statistik agregat untuk dasbor
create or replace function public.ringkasan_prediksi()
returns json
language sql
security definer
set search_path = ''
as $$
  select json_build_object(
    'total',   (select count(*) from public.prediksi),
    'positif', (select count(*) from public.prediksi where label = 'positif'),
    'negatif', (select count(*) from public.prediksi where label = 'negatif'),
    'ragu',    (select count(*) from public.prediksi where label = 'ragu'),
    'benar',   (select count(*) from public.umpan_balik where benar),
    'salah',   (select count(*) from public.umpan_balik where not benar)
  );
$$;

revoke all on function public.ringkasan_prediksi() from public;
grant execute on function public.ringkasan_prediksi() to anon, authenticated;
