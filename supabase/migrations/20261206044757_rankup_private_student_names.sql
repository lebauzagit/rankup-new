-- Names are declared by students per enrollment, never derived from Auth or used in rankings.
alter table public.rankup_enrollments
  add column student_name text,
  add constraint rankup_enrollment_student_name_format check (
    student_name is null or (
      student_name = btrim(student_name)
      and char_length(student_name) between 2 and 120
      and student_name !~ '[[:cntrl:]]'
    )
  );

-- Keep the existing row policies: the student or an assigned reviewer can read.
grant select (student_name), insert (student_name) on public.rankup_enrollments to authenticated;

-- A narrow one-time write for existing enrollments. No direct UPDATE grant on names.
create function public.rankup_add_enrollment_student_name(p_enrollment uuid, p_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  student_name_input text := btrim(p_name);
begin
  if caller is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' or student_name_input is null then
    return false;
  end if;

  update public.rankup_enrollments
    set student_name = student_name_input
    where id = p_enrollment
      and student_id = caller
      and student_name is null
      and status in ('pending', 'approved');
  return found;
end;
$$;
revoke all on function public.rankup_add_enrollment_student_name(uuid, text) from public, anon, authenticated;
grant execute on function public.rankup_add_enrollment_student_name(uuid, text) to authenticated;
