-- Hold one short, recoverable delivery reservation per address across server instances.
create table rankup_ranking_internal.invitation_delivery_claims (
  email text primary key,
  claim_id uuid not null,
  claimed_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
alter table rankup_ranking_internal.invitation_delivery_claims enable row level security;
revoke all on rankup_ranking_internal.invitation_delivery_claims from public, anon, authenticated;

create function rankup_ranking_internal.claim_invitation_delivery(p_email text,p_school uuid,p_resend uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  address text := lower(btrim(p_email));
  pending rankup_ranking_internal.school_reviewer_invitations%rowtype;
  token uuid := gen_random_uuid();
begin
  if auth.uid() is null or not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if address is null or length(address) not between 3 and 254 then
    raise exception 'Invalid address' using errcode='22023';
  end if;
  if p_school is not null and not exists(select 1 from rankup_ranking_internal.schools where id=p_school) then
    return jsonb_build_object('error','invalid_school');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('rankup.invitation:' || address,0));
  if exists(select 1 from rankup_ranking_internal.invitation_delivery_claims
    where email=address and expires_at>clock_timestamp()) then
    return jsonb_build_object('error','pending');
  end if;
  if exists(select 1 from auth.users where lower(email)=address and email_confirmed_at is not null and deleted_at is null) then
    return jsonb_build_object('error','email_exists');
  end if;
  select i.* into pending from rankup_ranking_internal.school_reviewer_invitations i
    where i.invited_email=address and i.accepted_at is null and i.cancelled_at is null
    and (i.expires_at>now() or i.account_id=p_resend)
    order by i.expires_at desc limit 1;
  if p_resend is not null then
    if p_school is null or pending.account_id is distinct from p_resend or pending.school_id is distinct from p_school then
      return jsonb_build_object('error','changed');
    end if;
  elsif pending.account_id is not null then
    return jsonb_build_object('error',case when pending.school_id=p_school or p_school is null then 'pending' else 'invalid_school' end);
  end if;
  delete from rankup_ranking_internal.invitation_delivery_claims where expires_at<=clock_timestamp();
  insert into rankup_ranking_internal.invitation_delivery_claims(email,claim_id,claimed_by,expires_at)
    values(address,token,auth.uid(),clock_timestamp()+interval '2 minutes');
  return jsonb_build_object('claimId',token);
end;
$$;

create function rankup_ranking_internal.release_invitation_delivery(p_email text,p_claim uuid)
returns void language sql security definer set search_path = '' as $$
  delete from rankup_ranking_internal.invitation_delivery_claims
  where email=lower(btrim(p_email)) and claim_id=p_claim and claimed_by=auth.uid();
$$;

create function public.rankup_claim_invitation_delivery(p_email text,p_school uuid,p_resend uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.claim_invitation_delivery(p_email,p_school,p_resend);
$$;

create function public.rankup_release_invitation_delivery(p_email text,p_claim uuid)
returns void language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.release_invitation_delivery(p_email,p_claim);
$$;

revoke all on function rankup_ranking_internal.claim_invitation_delivery(text,uuid,uuid),
  rankup_ranking_internal.release_invitation_delivery(text,uuid),
  public.rankup_claim_invitation_delivery(text,uuid,uuid), public.rankup_release_invitation_delivery(text,uuid)
  from public,anon,authenticated;
grant execute on function rankup_ranking_internal.claim_invitation_delivery(text,uuid,uuid),
  rankup_ranking_internal.release_invitation_delivery(text,uuid),
  public.rankup_claim_invitation_delivery(text,uuid,uuid), public.rankup_release_invitation_delivery(text,uuid)
  to authenticated;


-- Refresh only the existing, still pending invitation; never reopen a
-- canceled invitation if a cancellation wins while a resend is in flight.
create function rankup_ranking_internal.refresh_reviewer_invitation(p_email text,p_school uuid,p_account uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  perform 1 from auth.users where id=p_account and email_confirmed_at is null
    and deleted_at is null and lower(email)=lower(btrim(p_email)) for update;
  if not found then return false; end if;
  update rankup_ranking_internal.school_reviewer_invitations
    set expires_at=clock_timestamp()+interval '24 hours'
    where account_id=p_account and school_id=p_school and invited_email=lower(btrim(p_email))
      and accepted_at is null and cancelled_at is null;
  return found;
end;
$$;

create function public.rankup_refresh_reviewer_invitation(p_email text,p_school uuid,p_account uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.refresh_reviewer_invitation(p_email,p_school,p_account);
$$;
revoke all on function rankup_ranking_internal.refresh_reviewer_invitation(text,uuid,uuid),
  public.rankup_refresh_reviewer_invitation(text,uuid,uuid) from public,anon,authenticated;
grant execute on function rankup_ranking_internal.refresh_reviewer_invitation(text,uuid,uuid),
  public.rankup_refresh_reviewer_invitation(text,uuid,uuid) to authenticated;
