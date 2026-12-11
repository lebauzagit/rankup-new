-- Reference catalog. Existing plans keep their saved names and formats.
create table rankup_ranking_internal.subject_catalog (
  id uuid primary key default gen_random_uuid(),
  label text not null check (label = btrim(label) and length(label) between 1 and 100 and label !~ '[[:cntrl:]]'),
  subject_key text generated always as (
    case rankup_ranking_internal.catalog_subject_key(label)
      when 'matematicas' then 'matematica'
      else rankup_ranking_internal.catalog_subject_key(label)
    end
  ) stored unique,
  model text not null check (model in ('priority','standard','practical')),
  partial_format text not null check (partial_format in ('exam','seminar','tickets','project','activity')),
  final_format text not null check (final_format in ('exam','seminar','tickets','project','activity')),
  active boolean not null default true,
  revision integer not null default 1 check (revision > 0),
  check (model <> 'priority' or (partial_format = 'exam' and final_format = 'exam')),
  check (model <> 'practical' or (partial_format = 'activity' and final_format = 'activity')),
  check (subject_key not in ('matematica','espanol','historia') or model = 'priority'),
  check (subject_key <> 'educacion fisica' or model = 'practical')
);
alter table rankup_ranking_internal.subject_catalog enable row level security;
revoke all on rankup_ranking_internal.subject_catalog from public, anon, authenticated;

insert into rankup_ranking_internal.subject_catalog(label,model,partial_format,final_format) values
 ('Matemática','priority','exam','exam'),
 ('Español','priority','exam','exam'),
 ('Historia','priority','exam','exam'),
 ('Biología','standard','exam','exam'),
 ('Geografía','standard','exam','exam'),
 ('Química','standard','exam','exam'),
 ('Física','standard','exam','exam'),
 ('Cultura política','standard','seminar','project'),
 ('Preparación ciudadana','standard','seminar','project'),
 ('Educación cívica','standard','seminar','project'),
 ('Inglés','standard','seminar','project'),
 ('Informática','standard','seminar','project'),
 ('Educación Física','practical','activity','activity');

create function rankup_ranking_internal.subject_catalog_json(p rankup_ranking_internal.subject_catalog)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',p.id,'label',p.label,'model',p.model,'partialFormat',p.partial_format,
    'finalFormat',p.final_format,'active',p.active,'revision',p.revision);
$$;

create function rankup_ranking_internal.manage_subject_catalog(p_action text, p_entry jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare subject rankup_ranking_internal.subject_catalog%rowtype;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if p_action = 'list' then
    return coalesce((select jsonb_agg(rankup_ranking_internal.subject_catalog_json(s) order by s.active desc,s.subject_key)
      from rankup_ranking_internal.subject_catalog s),'[]'::jsonb);
  end if;
  if p_action is null or p_action not in ('create','update') or p_entry is null or jsonb_typeof(p_entry) <> 'object'
    or octet_length(p_entry::text) > 4096 or jsonb_typeof(p_entry->'active') is distinct from 'boolean' then
    raise exception 'Invalid subject' using errcode='22023';
  end if;
  if p_action = 'create' then
    insert into rankup_ranking_internal.subject_catalog(label,model,partial_format,final_format,active)
    values (btrim(p_entry->>'label'),p_entry->>'model',p_entry->>'partialFormat',p_entry->>'finalFormat',(p_entry->>'active')::boolean)
    returning * into subject;
  else
    select * into subject from rankup_ranking_internal.subject_catalog
      where id = (p_entry->>'id')::uuid for update;
    if not found then raise exception 'Subject not found' using errcode='P0002'; end if;
    if subject.revision is distinct from (p_entry->>'revision')::integer then
      raise exception 'Subject revision changed' using errcode='40001';
    end if;
    if subject.label is distinct from p_entry->>'label' then
      raise exception 'Existing subject names cannot be changed' using errcode='22023';
    end if;
    update rankup_ranking_internal.subject_catalog s
      set model=p_entry->>'model',partial_format=p_entry->>'partialFormat',final_format=p_entry->>'finalFormat',
        active=(p_entry->>'active')::boolean,revision=s.revision+1
      where s.id=subject.id returning * into subject;
  end if;
  return rankup_ranking_internal.subject_catalog_json(subject);
end;
$$;

create function public.rankup_manage_subject_catalog(p_action text, p_entry jsonb default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.manage_subject_catalog(p_action,p_entry);
$$;
revoke all on function rankup_ranking_internal.subject_catalog_json(rankup_ranking_internal.subject_catalog),
  rankup_ranking_internal.manage_subject_catalog(text,jsonb),
  public.rankup_manage_subject_catalog(text,jsonb) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.manage_subject_catalog(text,jsonb),
  public.rankup_manage_subject_catalog(text,jsonb) to authenticated;
