-- PRODUCT LAB — مخطط Supabase (المرحلة التالية: مزامنة البيانات بين الأجهزة)
-- التطبيق يعمل حالياً بتخزين محلي (IndexedDB) عبر واجهة repo في src/lib/storage.ts.
-- لتفعيل المزامنة: أنشئي مشروع Supabase، نفذي هذا الملف، ثم أضيفي محوّل Supabase بنفس واجهة repo.

create table if not exists public.products (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,           -- كائن Product كاملاً (بدون الصور الكبيرة)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reports (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('product','compat','makeup','routine')),
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.reports enable row level security;

create policy "own products" on public.products for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own reports"  on public.reports  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists products_user_idx on public.products(user_id, updated_at desc);
create index if not exists reports_user_idx on public.reports(user_id, created_at desc);
-- صور المستخدمة تُحفظ في Storage bucket خاص باسم product-photos مع سياسة مماثلة.
