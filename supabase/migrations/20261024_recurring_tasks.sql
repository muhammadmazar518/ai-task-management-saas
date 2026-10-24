alter table public.tasks
  add column if not exists recurrence text not null default 'none'
    check (recurrence in ('none', 'daily', 'weekly', 'monthly', 'yearly')),
  add column if not exists recurring_parent_id uuid
    references public.tasks(id) on delete set null;

create index if not exists tasks_recurring_parent_id_idx
  on public.tasks (recurring_parent_id)
  where recurring_parent_id is not null;