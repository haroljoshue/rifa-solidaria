-- Ejecuta este script en el SQL Editor de Supabase (una sola vez)
create table if not exists public.tickets (
  ticket_number integer primary key check (ticket_number >= 1 and ticket_number <= 300),
  name text not null,
  phone text default '',
  status text not null default 'pending' check (status in ('pending', 'paid')),
  created_at timestamptz not null default now()
);

alter table public.tickets enable row level security;

create policy "Lectura publica" on public.tickets for select using (true);
create policy "Registro publico" on public.tickets for insert with check (true);
create policy "Actualizacion admin" on public.tickets for update using (true);
create policy "Eliminacion admin" on public.tickets for delete using (true);

-- Opcional: habilitar Realtime para la tabla tickets
alter publication supabase_realtime add table public.tickets;
