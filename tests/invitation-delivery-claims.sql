-- Run with the school-reviewer fixtures, in a transaction; all data are fictional.
insert into auth.users (id,email,invited_at) values ('00000000-0000-0000-0044-000000000160','resend-qa@example.test',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000050',true);
do $$
declare
  s uuid := '00000000-0000-0000-0044-000000000002';
  other uuid := '00000000-0000-0000-0044-000000000003';
  u uuid := '00000000-0000-0000-0044-000000000160';
  reply jsonb;
  next_claim jsonb;
begin
  if not public.rankup_register_school_reviewer_invitation(s,u,'resend-qa@example.test') then raise exception 'Could not create pending fixture'; end if;
  reply := public.rankup_claim_invitation_delivery(' Race@example.test ',s,null);
  if reply->>'claimId' is null then raise exception 'First request was not reserved'; end if;
  if public.rankup_claim_invitation_delivery('race@example.test',s,null)->>'error' is distinct from 'pending'
    then raise exception 'A second request could reserve the same address'; end if;
  perform public.rankup_release_invitation_delivery('race@example.test',gen_random_uuid());
  if public.rankup_claim_invitation_delivery('race@example.test',s,null)->>'error' is distinct from 'pending'
    then raise exception 'An unrelated request released the reservation'; end if;
  perform public.rankup_release_invitation_delivery('race@example.test',(reply->>'claimId')::uuid);
  next_claim := public.rankup_claim_invitation_delivery('race@example.test',s,null);
  if next_claim->>'claimId' is null then raise exception 'The reservation was not released'; end if;
  if public.rankup_claim_invitation_delivery('resend-qa@example.test',s,null)->>'error' is distinct from 'pending'
    then raise exception 'A duplicate school invitation was allowed'; end if;
  if public.rankup_claim_invitation_delivery('resend-qa@example.test',other,null)->>'error' is distinct from 'invalid_school'
    then raise exception 'A pending invitation was allowed into another school'; end if;
  if public.rankup_claim_invitation_delivery('resend-qa@example.test',null,null)->>'error' is distinct from 'pending'
    then raise exception 'A general invitation bypassed a pending school invitation'; end if;
  if public.rankup_claim_invitation_delivery('resend-qa@example.test',other,u)->>'error' is distinct from 'changed'
    then raise exception 'The wrong school could resend an invitation'; end if;
  reply := public.rankup_claim_invitation_delivery('resend-qa@example.test',s,u);
  if reply->>'claimId' is null or not public.rankup_refresh_reviewer_invitation('resend-qa@example.test',s,u)
    then raise exception 'Explicit resend could not refresh the matching invitation'; end if;
end;
$$;
reset role;
