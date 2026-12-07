insert into auth.users(id) values ('8bb4f054-bbe7-41fa-b4e6-a41b163bc1b3');
insert into rankup_ranking_internal.catalog_admins values ('8bb4f054-bbe7-41fa-b4e6-a41b163bc1b3');
set local role authenticated;
select set_config('request.jwt.claim.sub','8bb4f054-bbe7-41fa-b4e6-a41b163bc1b3',true);
do $test$
declare
  plan constant jsonb := '{
    "months":["2027-02"],
    "subjects":[
      {"label":"Matemática","systematics":[1],"partials":1,"final":true},
      {"label":"Geografía","systematics":[1],"partials":1,"final":true,"partialFormat":"seminar","finalFormat":"tickets"},
      {"label":"Inglés","systematics":[1],"partials":1,"final":true,"partialFormat":"seminar","finalFormat":"project"},
      {"label":"Educación Física","systematics":[1],"partials":1,"final":true}
    ]
  }';
begin
  begin
    perform public.rankup_catalog_manage('save','10','formats-unknown', jsonb_set(plan,'{subjects,1,finalFormat}','"unknown"'),0);
    raise exception 'Unknown assessment format accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.rankup_catalog_manage('save','10','formats-priority',jsonb_set(plan,'{subjects,0,finalFormat}','"seminar"'),0);
    raise exception 'Prioritized subject allowed a non-exam closure';
  exception when check_violation then null; end;
  begin
    perform public.rankup_catalog_manage('save','10','formats-pe',jsonb_set(plan,'{subjects,3,partialFormat}','"exam"'),0);
    raise exception 'Physical education allowed a written partial';
  exception when check_violation then null; end;
  perform public.rankup_catalog_manage('save','10','formats-excess-partial',
    jsonb_set(plan,'{subjects,0,partials}','2'),0);
  begin
    perform public.rankup_catalog_manage('activate','10','formats-excess-partial',null,1);
    raise exception 'Two partial grading slots were accepted in a short period';
  exception when check_violation then null; end;
  perform public.rankup_catalog_manage('save','10','formats-valid',plan,0);
  perform public.rankup_catalog_manage('activate','10','formats-valid',null,1);
end
$test$;
reset role;
do $test$
begin
  if not exists (select 1 from public.rankup_exams where period_key='formats-valid' and subject_label='Geografía' and ranking_kind='final' and exam_label='Evaluación por boletas' and max_score=100 and assessment_format='tickets')
    or not exists (select 1 from public.rankup_exams where period_key='formats-valid' and subject_label='Geografía' and ranking_kind='partial' and exam_label='Seminario integrador 1' and max_score=100 and assessment_format='seminar')
    or not exists (select 1 from public.rankup_exams where period_key='formats-valid' and subject_label='Inglés' and ranking_kind='final' and assessment_format='project')
    or not exists (select 1 from public.rankup_exams where period_key='formats-valid' and subject_label='Matemática' and ranking_kind='final' and assessment_format='exam')
    or (select count(*) from public.rankup_exams where period_key='formats-valid' and subject_label='Educación Física' and assessment_format='activity') <> 3
    or not exists (select 1 from public.rankup_exams where period_key='formats-valid' and subject_label='Educación Física' and ranking_kind='systematic' and max_score=20)
    then raise exception 'Formats did not preserve labels, components or scales'; end if;
end
$test$;
