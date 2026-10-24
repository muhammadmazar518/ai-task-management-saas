
create unique index if not exists tasks_recurring_occurrence_unique_idx
  on public.tasks (user_id, recurring_parent_id, due_date)
  where recurring_parent_id is not null
    and due_date is not null;

create or replace function public.complete_recurring_task(
  p_task_id uuid
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  current_task public.tasks%rowtype;
  completed_task public.tasks%rowtype;
  next_task public.tasks%rowtype;
  series_id uuid;
  next_due_date date;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select t.*
    into current_task
    from public.tasks as t
   where t.id = p_task_id
     and t.user_id = auth.uid()
   for update;

  if not found then
    raise exception 'Task not found or access denied';
  end if;

  if current_task.status <> 'done' then
    update public.tasks as t
       set status = 'done'
     where t.id = current_task.id
       and t.user_id = auth.uid()
    returning t.* into completed_task;
  else
    completed_task := current_task;
  end if;

  series_id := coalesce(current_task.recurring_parent_id, current_task.id);

  if current_task.recurrence <> 'none'
     and current_task.due_date is not null then

    next_due_date := case current_task.recurrence
      when 'daily' then current_task.due_date + 1
      when 'weekly' then current_task.due_date + 7
      when 'monthly' then (current_task.due_date + interval '1 month')::date
      when 'yearly' then (current_task.due_date + interval '1 year')::date
      else null
    end;

    if next_due_date is not null then
      select t.*
        into next_task
        from public.tasks as t
       where t.user_id = current_task.user_id
         and t.recurring_parent_id = series_id
         and t.due_date = next_due_date
       for update;

      if not found then
        insert into public.tasks (
          user_id, title, priority, status, due_date,
          recurrence, recurring_parent_id
        )
        values (
          current_task.user_id,
          current_task.title,
          current_task.priority,
          'todo',
          next_due_date,
          current_task.recurrence,
          series_id
        )
        on conflict (user_id, recurring_parent_id, due_date)
          where recurring_parent_id is not null
            and due_date is not null
        do nothing
        returning * into next_task;

        if not found then
          select t.*
            into next_task
            from public.tasks as t
           where t.user_id = current_task.user_id
             and t.recurring_parent_id = series_id
             and t.due_date = next_due_date;
        end if;
      end if;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'completed_task', pg_catalog.to_jsonb(completed_task),
    'next_task', case
      when next_task.id is not null then pg_catalog.to_jsonb(next_task)
      else null
    end
  );
end;
$function$;

revoke execute on function public.complete_recurring_task(uuid)
  from public, anon;

grant execute on function public.complete_recurring_task(uuid)
  to authenticated;