-- Skema Supabase untuk Dasbor Sentimen. Jalankan seluruhnya di SQL Editor (aman dijalankan ulang).
-- Prinsip: pengunjung hanya boleh MENAMBAH data dan tidak bisa membaca apa pun (termasuk teks).
-- Teks hanya disimpan bila pengunjung mencentang izin. Kolom model membedakan 'linear' dan 'distilbert'.

create table if not exists public.prediksi (
  id uuid primary key default gen_random_uuid(),
  model text not null default 'linear',
  label text not null check (label in ('positif','negatif','ragu')),
  skor real,
  p_positif real,
  keyakinan real not null check (keyakinan between 0 and 1),
  teks text check (teks is null or char_length(teks) <= 500),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.umpan_balik (
  id bigint generated always as identity primary key,
  prediksi_id uuid not null references public.prediksi(id) on delete cascade,
  benar boolean not null,
  dibuat_pada timestamptz not null default now()
);

-- Migrasi untuk tabel lama (dibuat sebelum kolom teks/model/p_positif ada)
alter table public.prediksi add column if not exists teks text check (teks is null or char_length(teks) <= 500);
alter table public.prediksi add column if not exists model text not null default 'linear';
alter table public.prediksi add column if not exists p_positif real;
alter table public.prediksi alter column skor drop not null;

alter table public.prediksi drop constraint if exists prediksi_skor_check;
alter table public.prediksi add constraint prediksi_skor_check check (skor is null or skor between -50 and 50);
alter table public.prediksi drop constraint if exists prediksi_model_check;
alter table public.prediksi add constraint prediksi_model_check check (model in ('linear','distilbert'));
alter table public.prediksi drop constraint if exists prediksi_p_positif_check;
alter table public.prediksi add constraint prediksi_p_positif_check check (p_positif is null or p_positif between 0 and 1);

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

-- Statistik agregat untuk dasbor, termasuk penilaian per model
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
    'salah',   (select count(*) from public.umpan_balik where not benar),
    'per_model', (
      select coalesce(json_object_agg(m.model, json_build_object('total', m.total, 'benar', m.benar, 'salah', m.salah)), '{}'::json)
      from (
        select p.model,
               count(distinct p.id) as total,
               count(u.id) filter (where u.benar) as benar,
               count(u.id) filter (where not u.benar) as salah
        from public.prediksi p
        left join public.umpan_balik u on u.prediksi_id = p.id
        group by p.model
      ) m
    )
  );
$$;

revoke all on function public.ringkasan_prediksi() from public;
grant execute on function public.ringkasan_prediksi() to anon, authenticated;

-- Contoh analisis (jalankan sebagai pemilik di SQL Editor): kalimat yang dinilai pengunjung salah, per model
-- select p.model, p.teks, p.label, p.p_positif, p.keyakinan
-- from public.prediksi p join public.umpan_balik u on u.prediksi_id = p.id
-- where not u.benar and p.teks is not null order by p.dibuat_pada desc limit 50;
