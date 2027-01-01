-- Forward migration. Existing approvals remain fixtures. Live enrollment requires
-- a separately reviewed tenant, owner and immutable offer from the provisioning authority.
ALTER TABLE gym_private.approvals ADD COLUMN live boolean NOT NULL DEFAULT false;
CREATE TABLE gym_private.confirmations(
 tenant_id uuid NOT NULL, membership uuid NOT NULL, actor uuid NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,membership),
 FOREIGN KEY(tenant_id,membership) REFERENCES gym_private.events(tenant_id,request),
 FOREIGN KEY(tenant_id,actor) REFERENCES public.gym_users(tenant_id,id)
);
ALTER TABLE gym_private.confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gym_private.confirmations FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped_confirm ON gym_private.confirmations TO app_workforce_resolver
 USING(tenant_id::text=current_setting('gym.scope',true)) WITH CHECK(tenant_id::text=current_setting('gym.scope',true));
GRANT SELECT,INSERT ON gym_private.confirmations TO app_workforce_resolver;
GRANT SELECT(plan_id,billing_option,price_paise) ON public.saas_plan_versions TO app_workforce_resolver;
GRANT SELECT(id,tier) ON public.saas_plans TO app_workforce_resolver;
CREATE POLICY approved_offer ON public.saas_plans FOR SELECT TO app_workforce_resolver USING(
 EXISTS(SELECT FROM public.saas_plan_versions v JOIN gym_private.approvals a ON a.version_id=v.id
 WHERE a.live AND a.tenant_id::text=current_setting('gym.scope',true) AND v.plan_id=saas_plans.id));
CREATE POLICY confirm_event ON public.tenant_audit_logs FOR INSERT TO app_workforce_resolver
 WITH CHECK(tenant_id::text=current_setting('gym.scope',true) AND actor_kind='WORKFORCE' AND action='GYM_confirm');
GRANT CREATE ON SCHEMA gym_private TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
CREATE FUNCTION gym_private.live_context(ref text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ctx jsonb:=gym_private.context(ref);
BEGIN
 IF NOT EXISTS(SELECT FROM gym_private.approvals WHERE tenant_id=(ctx->>'tenantId')::uuid AND live)
 THEN RAISE insufficient_privilege; END IF;
 RETURN ctx;
END $$;
CREATE FUNCTION gym_private.live_offer(ref text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ctx jsonb:=gym_private.live_context(ref); offer jsonb;
BEGIN
 IF ctx->>'role'<>'OWNER' OR ctx->>'state'<>'NO_PLAN' THEN RAISE insufficient_privilege; END IF;
 SELECT jsonb_build_object('version',v.id,'tier',p.tier,'cycle',v.billing_option,'members',v.member_limit,
 'staff',v.staff_limit,'pricePaise',v.price_paise::text) INTO STRICT offer
 FROM public.saas_plan_versions v JOIN public.saas_plans p ON p.id=v.plan_id WHERE v.id=(ctx->>'version')::uuid;
 RETURN offer;
END $$;
CREATE FUNCTION gym_private.live_operate(ref text, cmd jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ctx jsonb:=gym_private.live_context(ref); tid uuid:=(ctx->>'tenantId')::uuid; aid uuid:=(ctx->>'ownerId')::uuid;
 membership_id uuid; member_id uuid; result_data jsonb;
BEGIN
 IF cmd->>'op'='confirm' THEN
  IF ctx->>'role'<>'OWNER' OR (gym_private.operations_v5(ref,'{"op":"read"}')->>'readOnly')::boolean IS DISTINCT FROM false
  THEN RAISE insufficient_privilege; END IF;
  membership_id:=(cmd->>'membership')::uuid;
  SELECT c.member INTO STRICT member_id FROM gym_private.charges c
  JOIN gym_private.terms t ON t.tenant_id=c.tenant_id AND t.member=c.member AND t.starts=c.starts
  JOIN public.members m ON m.tenant_id=c.tenant_id AND m.id=c.member
  WHERE c.tenant_id=tid AND c.membership=membership_id AND NOT t.prior_fixture
  AND m.archived_at IS NULL AND t.ends>(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date;
  INSERT INTO gym_private.confirmations(tenant_id,membership,actor) VALUES(tid,membership_id,aid) ON CONFLICT DO NOTHING;
  IF FOUND THEN
   INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
   VALUES(tid,'WORKFORCE',aid,'GYM_confirm','MEMBER',member_id,jsonb_build_object('membership',membership_id));
  END IF;
  RETURN jsonb_build_object('confirmed',true);
 END IF;
 result_data:=gym_private.operate(ref,cmd);
 RETURN result_data;
END $$;
REVOKE ALL ON FUNCTION gym_private.live_context(text),gym_private.live_offer(text),gym_private.live_operate(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gym_private.live_context(text),gym_private.live_offer(text),gym_private.live_operate(text,jsonb) TO app_runtime;
CREATE OR REPLACE FUNCTION gym_private.operations_v5(ref text, cmd jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 ctx jsonb:=gym_private.context(ref); tid uuid:=(ctx->>'tenantId')::uuid;
 aid uuid:=(ctx->>'ownerId')::uuid; owner_access boolean:=ctx->>'role'='OWNER';
 rights text[]:=public.phase2_current_workforce_grants(ref);
 op text:=cmd->>'op'; req uuid:=(cmd->>'request')::uuid;
 mid uuid:=(cmd->>'member')::uuid; pid uuid:=(cmd->>'plan')::uuid;
 today date:=(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date;
 prior gym_private.events; p gym_private.plans; last_term gym_private.terms;
 digest text:=encode(sha256(convert_to(cmd::text,'UTF8')),'hex');
 start_day date:=today; end_day date; anchor_day int; kind_name text:='INITIAL';
 output jsonb; required_key text; version_num int; capacity int; state text;
BEGIN
 SELECT CASE WHEN s.current_period_end>clock_timestamp() THEN 'ACTIVE'
             WHEN s.grace_ends_at>clock_timestamp() THEN 'GRACE_PERIOD' END, v.member_limit
 INTO state,capacity FROM public.saas_subscriptions s JOIN public.saas_plan_versions v ON v.id=s.plan_version_id
 WHERE s.tenant_id=tid AND s.plan_version_id=(ctx->>'version')::uuid AND s.billing_status=ctx->>'state'
 AND s.billing_status IN ('ACTIVE','GRACE_PERIOD');
 IF state IS NULL THEN
  IF owner_access AND op='read' THEN RETURN jsonb_build_object('readOnly',true,'role','OWNER','state',CASE WHEN ctx->>'state' IN ('ACTIVE','GRACE_PERIOD') THEN 'EXPIRED' ELSE ctx->>'state' END); END IF;
  RAISE insufficient_privilege;
 END IF;
 IF op='read' THEN
  output:=jsonb_build_object('role',ctx->>'role','keys',rights,'state',state,'today',today,'readOnly',false,'live',EXISTS(SELECT FROM gym_private.approvals WHERE tenant_id=tid AND live));
  IF owner_access OR 'members.view'=ANY(rights) THEN
   output:=output||jsonb_build_object('members',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',m.id,'revision',(SELECT count(*) FROM gym_private.events e WHERE e.tenant_id=tid
       AND e.result->>'member'=m.id::text AND e.operation IN ('register','rename','edit','archive')),'name',m.full_name,'archived',m.archived_at IS NOT NULL,
     'terms',coalesce((SELECT jsonb_agg(jsonb_build_object('start',t.starts,'end',t.ends,'name',pv.title,
        'pricePaise',t.price::text,'revision',t.revision,'kind',t.kind,'anchor',t.anchor,
        'membershipId',(SELECT membership FROM gym_private.charges ch WHERE ch.tenant_id=t.tenant_id AND ch.member=t.member AND ch.starts=t.starts),
'status',CASE WHEN NOT t.prior_fixture AND NOT EXISTS(SELECT FROM gym_private.charges ch JOIN gym_private.confirmations cf USING(tenant_id,membership)
 WHERE ch.tenant_id=t.tenant_id AND ch.member=t.member AND ch.starts=t.starts) THEN CASE WHEN t.ends<=today THEN 'LAPSED_UNACTIVATED' ELSE 'PENDING_ACTIVATION' END
           WHEN t.ends<=today THEN 'EXPIRED' WHEN t.starts>today THEN 'SCHEDULED' ELSE 'ACTIVE' END)
        ORDER BY t.starts) FROM gym_private.terms t JOIN gym_private.plans pv USING(tenant_id,plan,revision)
        WHERE t.tenant_id=tid AND t.member=m.id AND (owner_access OR 'membership.renew'=ANY(rights))),'[]'::jsonb))
     ||CASE WHEN owner_access THEN jsonb_build_object('phone',m.phone,'dob',m.dob,'whatsapp',m.whatsapp_e164,
        'identityVersion',m.identity_version::text,'reviewRequested',EXISTS(SELECT FROM gym_private.events e WHERE e.tenant_id=tid AND e.operation='review' AND e.result->>'member'=m.id::text))
        ELSE '{}'::jsonb END ORDER BY m.full_name,m.id)
    FROM public.members m JOIN gym_private.profiles x ON (m.tenant_id,m.id)=(x.tenant_id,x.member)
    WHERE m.tenant_id=tid AND (owner_access OR m.archived_at IS NULL)),'[]'::jsonb));
  END IF;
  IF owner_access OR 'plans.view'=ANY(rights) THEN
   output:=output||jsonb_build_object('plans',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',q.plan,'revision',q.revision,'name',q.title,'durationValue',q.duration,
     'durationUnit',q.unit,'pricePaise',q.paise::text,'active',q.active)
     ||CASE WHEN owner_access THEN jsonb_build_object('history',coalesce((
       SELECT jsonb_agg(jsonb_build_object('revision',v.revision,'name',v.title,'durationUnit',v.unit,'durationValue',v.duration,
        'pricePaise',v.paise::text,'active',v.active) ORDER BY v.revision DESC)
       FROM gym_private.plans v WHERE v.tenant_id=tid AND v.plan=q.plan AND v.revision<q.revision),'[]'::jsonb))
       ELSE '{}'::jsonb END ORDER BY q.title,q.plan)
    FROM (SELECT DISTINCT ON(plan) * FROM gym_private.plans WHERE tenant_id=tid ORDER BY plan,revision DESC) q
    WHERE owner_access OR q.active),'[]'::jsonb));
  END IF;
  RETURN output;
 END IF;
 required_key:=CASE op WHEN 'register' THEN 'members.register' WHEN 'rename' THEN 'members.edit' WHEN 'assign' THEN 'membership.renew' END;
 IF op IN ('register','rename','edit','plan') AND (coalesce(length(trim(cmd->>'name')),0) NOT BETWEEN 1 AND 120
    OR cmd->>'name'<>trim(cmd->>'name')) THEN RAISE check_violation; END IF;
 IF op IN ('register','edit') AND (cmd->>'dob')::date>today THEN RAISE check_violation; END IF;
 IF req IS NULL OR (NOT owner_access AND (required_key IS NULL OR NOT (required_key=ANY(rights)))) THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO prior FROM gym_private.events WHERE tenant_id=tid AND request=req;
 IF FOUND THEN
  IF prior.actor<>aid OR prior.fingerprint<>digest OR prior.operation<>op THEN RAISE unique_violation; END IF;
  RETURN prior.result;
 END IF;
 IF op='register' THEN
  IF (SELECT count(*) FROM public.members WHERE tenant_id=tid AND archived_at IS NULL)>=capacity THEN RAISE check_violation; END IF;
  mid:=gen_random_uuid();
  INSERT INTO public.members(tenant_id,id,full_name,whatsapp_e164,phone,dob)
  VALUES(tid,mid,cmd->>'name',cmd->>'whatsapp',cmd->>'phone',(cmd->>'dob')::date);
  INSERT INTO gym_private.profiles VALUES(tid,mid);
  output:=jsonb_build_object('member',mid);
 ELSIF op='plan' THEN
  IF pid IS NULL THEN pid:=gen_random_uuid(); version_num:=1;
  ELSE
   SELECT max(revision)+1 INTO version_num FROM gym_private.plans WHERE tenant_id=tid AND plan=pid;
   IF version_num IS NULL OR version_num-1 IS DISTINCT FROM (cmd->>'revision')::int THEN RAISE unique_violation; END IF;
  END IF;
  INSERT INTO gym_private.plans VALUES(tid,pid,version_num,cmd->>'name',cmd->>'durationUnit',(cmd->>'durationValue')::int,
    (cmd->>'pricePaise')::bigint,(cmd->>'active')::boolean);
  output:=jsonb_build_object('plan',pid,'revision',version_num);
 ELSE
  IF op='review' THEN
   PERFORM 1 FROM public.members m JOIN gym_private.profiles x ON (m.tenant_id,m.id)=(x.tenant_id,x.member)
   WHERE m.tenant_id=tid AND m.id=mid AND m.archived_at IS NOT NULL;
  ELSE
  PERFORM 1 FROM public.members m JOIN gym_private.profiles x ON (m.tenant_id,m.id)=(x.tenant_id,x.member)
   WHERE m.tenant_id=tid AND m.id=mid AND m.archived_at IS NULL FOR UPDATE OF m;
  END IF;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  IF op IN ('rename','edit','archive','review') THEN
   SELECT count(*) INTO version_num FROM gym_private.events e WHERE e.tenant_id=tid AND e.result->>'member'=mid::text
     AND e.operation IN ('register','rename','edit','archive');
   IF version_num IS DISTINCT FROM (cmd->>'revision')::int THEN RAISE unique_violation; END IF;
  END IF;
  output:=jsonb_build_object('member',mid);
  CASE op
   WHEN 'rename' THEN UPDATE public.members SET full_name=cmd->>'name' WHERE tenant_id=tid AND id=mid;
   WHEN 'edit' THEN UPDATE public.members SET full_name=cmd->>'name',phone=cmd->>'phone',dob=(cmd->>'dob')::date WHERE tenant_id=tid AND id=mid;
   WHEN 'archive' THEN
    IF public.phase2_archive_member(ref,mid,digest) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
   WHEN 'review' THEN
    IF EXISTS(SELECT FROM gym_private.events WHERE tenant_id=tid AND operation='review' AND result->>'member'=mid::text) THEN RAISE unique_violation; END IF;
    output:=output||jsonb_build_object('status','PENDING_REVIEW');
   WHEN 'assign' THEN
    SELECT * INTO STRICT p FROM gym_private.plans WHERE tenant_id=tid AND plan=pid ORDER BY revision DESC LIMIT 1;
    IF NOT p.active OR p.paise=0 OR p.revision IS DISTINCT FROM (cmd->>'revision')::int THEN RAISE check_violation; END IF;
    SELECT * INTO last_term FROM gym_private.terms WHERE tenant_id=tid AND member=mid ORDER BY ends DESC LIMIT 1;
    IF FOUND THEN
     -- A lapsed live term stays unconfirmed. A new term can begin after its end.
     IF last_term.starts>today OR EXISTS(
       SELECT FROM gym_private.terms t WHERE tenant_id=tid AND member=mid AND NOT prior_fixture
       AND (t.ends>today OR NOT EXISTS(SELECT FROM gym_private.approvals WHERE tenant_id=tid AND live))
       AND NOT EXISTS(SELECT FROM gym_private.charges ch JOIN gym_private.confirmations cf USING(tenant_id,membership)
 WHERE ch.tenant_id=t.tenant_id AND ch.member=t.member AND ch.starts=t.starts)
     ) THEN RAISE check_violation; END IF;
     IF last_term.ends>today THEN start_day:=last_term.ends; kind_name:='EARLY_RENEWAL';
     ELSE kind_name:='LATE_RENEWAL'; END IF;
    END IF;
    IF cmd->>'kind' IS DISTINCT FROM kind_name THEN RAISE check_violation; END IF;
    IF p.unit='MONTHS' THEN
     anchor_day:=coalesce(CASE WHEN last_term.ends=start_day THEN last_term.anchor END,extract(day FROM start_day)::int);
     end_day:=(date_trunc('month',start_day)+make_interval(months=>p.duration))::date;
     end_day:=least(end_day+anchor_day-1,(end_day+interval '1 month - 1 day')::date);
    ELSE end_day:=start_day+p.duration; END IF;
    INSERT INTO gym_private.terms(tenant_id,member,plan,revision,starts,ends,anchor,price,kind)
     VALUES(tid,mid,pid,p.revision,start_day,end_day,anchor_day,p.paise,kind_name);
    output:=output||jsonb_build_object('membershipId',req,'plan',pid,'revision',p.revision,'start',start_day,'end',end_day,'anchor',anchor_day,
      'pricePaise',p.paise::text,'kind',kind_name,'status','PENDING_ACTIVATION','charge',jsonb_build_object('id',gen_random_uuid(),'mode',CASE WHEN EXISTS(SELECT FROM gym_private.approvals WHERE tenant_id=tid AND live) THEN 'LIVE' ELSE 'SYNTHETIC_ONLY' END,'amountPaise',p.paise::text,'posted',false));
   ELSE RAISE insufficient_privilege;
  END CASE;
 END IF;
 INSERT INTO gym_private.events(tenant_id,actor,request,operation,fingerprint,result) VALUES(tid,aid,req,op,digest,output);
 IF op<>'archive' THEN
  INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
  VALUES(tid,'WORKFORCE',aid,'GYM_'||op,CASE WHEN op='plan' THEN 'PLAN' ELSE 'MEMBER' END,
   CASE WHEN op='plan' THEN pid ELSE mid END,jsonb_build_object('request',req,'changedFields',ARRAY(SELECT jsonb_object_keys(cmd-'op'-'request')))
   ||CASE WHEN op='assign' THEN output-'charge' WHEN op='plan' THEN output||jsonb_build_object('pricePaise',cmd->>'pricePaise') ELSE '{}'::jsonb END);
 END IF;
 RETURN output;
END $$;
CREATE OR REPLACE FUNCTION gym_private.finance_report(tid uuid,mid uuid,lo date,hi date,cutoff timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' SET datestyle='ISO, YMD' AS $$
DECLARE
 day_limit date:=(cutoff AT TIME ZONE 'Asia/Kolkata')::date;
 balances jsonb; history jsonb; gross numeric(38,0); reversed numeric(38,0); spent numeric(38,0);
 outstanding numeric(38,0); due_now numeric(38,0); net numeric(38,0); surplus numeric(38,0);
BEGIN
 WITH paid AS (
   SELECT a.charge,sum(a.amount) total FROM gym_private.allocations a
   JOIN gym_private.payments p ON p.tenant_id=a.tenant_id AND p.id=a.payment
   WHERE a.tenant_id=tid AND (mid IS NULL OR a.member=mid)
   AND p.recorded_at<=cutoff AND p.business_day<=day_limit
   AND NOT EXISTS(SELECT FROM gym_private.reversals r WHERE r.tenant_id=tid AND r.payment=p.id
                  AND r.recorded_at<=cutoff AND r.business_day<=day_limit)
   GROUP BY a.charge
 ), balances_at AS (
   SELECT c.*,c.amount-coalesce(paid.total,0) remaining FROM gym_private.charges c
   LEFT JOIN paid ON paid.charge=c.id
   WHERE c.tenant_id=tid AND (mid IS NULL OR c.member=mid) AND c.recorded_at<=cutoff AND c.business_day<=day_limit
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('charge',id,'planName',(SELECT pv.title FROM gym_private.terms t JOIN gym_private.plans pv USING(tenant_id,plan,revision)
 WHERE t.tenant_id=tid AND t.member=balances_at.member AND t.starts=balances_at.starts),'dueDate',due,'outstandingPaise',remaining::text)
   || CASE WHEN mid IS NULL THEN jsonb_build_object('member',member,'membership',membership,
   'date',business_day,'amountPaise',amount::text,'recordedAt',recorded_at) ELSE '{}'::jsonb END
   ORDER BY due,id) FILTER(WHERE mid IS NULL OR remaining>0),'[]'),
   coalesce(sum(remaining),0),coalesce(sum(remaining) FILTER(WHERE due<=day_limit),0)
 INTO balances,outstanding,due_now FROM balances_at;
 IF mid IS NOT NULL THEN RETURN jsonb_build_object('balances',balances); END IF;
 SELECT coalesce(sum(amount),0) INTO gross FROM gym_private.payments WHERE tenant_id=tid
 AND recorded_at<=cutoff AND business_day<=day_limit AND business_day>=lo AND business_day<hi;
 SELECT coalesce(sum(p.amount),0) INTO reversed FROM gym_private.reversals r JOIN gym_private.payments p
 ON p.tenant_id=r.tenant_id AND p.id=r.payment WHERE r.tenant_id=tid AND r.recorded_at<=cutoff
 AND r.business_day<=day_limit AND r.business_day>=lo AND r.business_day<hi;
 SELECT coalesce(sum(e.amount),0) INTO spent FROM gym_private.expenses e WHERE e.tenant_id=tid
 AND e.recorded_at<=cutoff AND e.business_day<=day_limit AND e.business_day>=lo AND e.business_day<hi
 AND NOT EXISTS(SELECT FROM gym_private.expenses x WHERE x.tenant_id=tid AND x.replaces=e.id AND x.recorded_at<=cutoff);
 net:=gross-reversed;
 surplus:=net-spent;
 SELECT coalesce(jsonb_agg(result||jsonb_build_object('actor',actor,'recordedAt',recorded_at)
 ORDER BY recorded_at,request),'[]') INTO history FROM gym_private.events
 WHERE tenant_id=tid AND operation IN ('pay','reverse','expense','correct','void') AND recorded_at<=cutoff
 AND (result->>'date')::date<=day_limit;
 RETURN jsonb_build_object('from',lo,'to',hi,'asOf',to_char(cutoff,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'businessCutoff',day_limit,'policy','REVERSAL_DATE','grossCollectionsPaise',gross::text,
 'reversedPaise',reversed::text,'collectionsPaise',net::text,'expensesPaise',spent::text,
 'surplusPaise',surplus::text,'outstandingPaise',outstanding::text,'dueNowPaise',due_now::text,
 'balances',balances,'history',history);
EXCEPTION WHEN numeric_value_out_of_range THEN
 RAISE WARNING 'Gym finance projection exceeded numeric bounds';
 RAISE;
END $$;
CREATE OR REPLACE FUNCTION gym_private.operate(ref text,cmd jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' SET datestyle='ISO, YMD' AS $$
DECLARE
 op text:=cmd->>'op'; ctx jsonb; tid uuid; aid uuid; mid uuid:=(cmd->>'member')::uuid;
 req uuid:=(cmd->>'request')::uuid; rights text[]; output jsonb; prior gym_private.events;
 digest text;
 stamp timestamptz; today date; d date; total bigint; item jsonb; target uuid;
 reason text:=cmd->>'reason'; category_name text:=cmd->>'category';
 payment_row gym_private.payments; expense_row gym_private.expenses;
 lo date; hi date; cutoff timestamptz;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE insufficient_privilege; END IF;
 IF op NOT IN ('assign','dues','report','pay','reverse','expense','correct','void') THEN
  RETURN gym_private.operations_v5(ref,cmd);
 END IF;
 ctx:=gym_private.context(ref);
 tid:=(ctx->>'tenantId')::uuid; aid:=(ctx->>'ownerId')::uuid;
 stamp:=date_trunc('milliseconds',clock_timestamp());
 today:=(stamp AT TIME ZONE 'Asia/Kolkata')::date;
 IF op='assign' THEN
  output:=gym_private.operations_v5(ref,cmd);
  SELECT due INTO d FROM gym_private.charges WHERE tenant_id=tid AND membership=req;
  IF NOT FOUND THEN
   IF cmd->>'dueDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE check_violation; END IF;
   d:=(cmd->>'dueDate')::date;
   IF d IS NULL OR d<today OR d::text<>cmd->>'dueDate' THEN RAISE check_violation; END IF;
   target:=(output#>>'{charge,id}')::uuid;
   INSERT INTO gym_private.charges VALUES(tid,target,mid,req,(output->>'start')::date,
     (output->>'pricePaise')::bigint,today,d,stamp);
   INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
   VALUES(tid,'WORKFORCE',aid,'GYM_charge','CHARGE',target,jsonb_build_object('request',req,'dueDate',d,'amountPaise',output->>'pricePaise'));
  ELSIF d IS NULL THEN
   -- Only migrated charges are undated. P5 already verified the current
   -- grants, actor and exact command. Preserve its original receipt shape.
   RETURN output;
  END IF;
  RETURN output||jsonb_build_object('dueDate',d);
 END IF;
 rights:=public.phase2_current_workforce_grants(ref);
 IF NOT EXISTS(SELECT FROM public.saas_subscriptions s WHERE s.tenant_id=tid
    AND s.plan_version_id=(ctx->>'version')::uuid AND s.billing_status=ctx->>'state'
    AND s.billing_status IN ('ACTIVE','GRACE_PERIOD') AND (s.current_period_end>stamp OR s.grace_ends_at>stamp))
 OR (ctx->>'role'<>'OWNER' AND (op NOT IN ('dues','pay') OR NOT coalesce('payments.record'=ANY(rights),false)))
 THEN RAISE insufficient_privilege; END IF;
 IF op='report' THEN
  lo:=coalesce((cmd->>'from')::date,date_trunc('month',today)::date);
  hi:=coalesce((cmd->>'to')::date,today+1);
  cutoff:=coalesce((cmd->>'asOf')::timestamptz,stamp);
  IF lo>=hi OR cutoff>stamp THEN RAISE check_violation; END IF;
  output:=gym_private.finance_report(tid,NULL,lo,hi,cutoff);
  -- Cutoffs cross JSON at millisecond precision. Keep the tenant lock through
  -- this tick so a later write cannot enter an already returned snapshot.
  IF clock_timestamp()<cutoff+interval '1 millisecond' THEN PERFORM pg_sleep(0.001); END IF;
  RETURN output;
 END IF;
 IF op='dues' THEN
  IF mid IS NULL OR NOT EXISTS(SELECT FROM public.members WHERE tenant_id=tid AND id=mid AND archived_at IS NULL)
   THEN RAISE insufficient_privilege; END IF;
  RETURN gym_private.finance_report(tid,mid,NULL,NULL,stamp);
 END IF;
 IF req IS NULL THEN RAISE check_violation; END IF;
 IF op='pay' THEN
  IF jsonb_typeof(cmd->'allocations') IS DISTINCT FROM 'array' OR jsonb_array_length(cmd->'allocations')=0
   THEN RAISE check_violation; END IF;
  -- The contract orders allocation pairs by canonical charge reference.
  cmd:=jsonb_set(cmd,'{allocations}',(
   SELECT jsonb_agg(value ORDER BY (value->>'charge') COLLATE "C")
   FROM jsonb_array_elements(cmd->'allocations')));
 END IF;
 digest:=encode(sha256(convert_to(cmd::text,'UTF8')),'hex');
 SELECT * INTO prior FROM gym_private.events WHERE tenant_id=tid AND request=req;
 IF FOUND THEN
  IF prior.actor<>aid OR prior.operation<>op THEN RAISE unique_violation; END IF;
  IF op='pay' AND prior.fingerprint<>digest THEN
   -- Older P6 receipts kept input order. Verify every pair before using that
   -- order to check the complete original command against its immutable digest.
   IF cmd->'allocations' IS DISTINCT FROM (
    SELECT jsonb_agg(value ORDER BY (value->>'charge') COLLATE "C")
    FROM jsonb_array_elements(prior.result->'allocations'))
   THEN RAISE unique_violation; END IF;
   cmd:=jsonb_set(cmd,'{allocations}',prior.result->'allocations');
   digest:=encode(sha256(convert_to(cmd::text,'UTF8')),'hex');
  END IF;
  IF prior.fingerprint<>digest THEN RAISE unique_violation; END IF;
  RETURN prior.result;
 END IF;
 IF op IN ('pay','expense','correct') THEN
  IF jsonb_typeof(cmd->'amountPaise') IS DISTINCT FROM 'string' OR cmd->>'amountPaise' !~ '^[1-9][0-9]{0,18}$'
   THEN RAISE check_violation; END IF;
  total:=(cmd->>'amountPaise')::bigint;
 END IF;
 IF op IN ('pay','expense') THEN
  IF cmd->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE check_violation; END IF;
  d:=(cmd->>'date')::date;
  IF d IS NULL OR d>today OR d::text<>cmd->>'date' THEN RAISE check_violation; END IF;
 END IF;
 IF op IN ('correct','void','reverse') AND (reason IS NULL OR length(trim(reason)) NOT BETWEEN 1 AND 200)
 THEN RAISE check_violation; END IF;
 CASE op
 WHEN 'pay' THEN
  PERFORM 1 FROM public.members WHERE tenant_id=tid AND id=mid AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  target:=(cmd->>'replaces')::uuid;
  IF target IS NOT NULL AND (ctx->>'role'<>'OWNER' OR NOT EXISTS(
    SELECT FROM gym_private.reversals WHERE tenant_id=tid AND member=mid AND payment=target AND business_day<=d))
   THEN RAISE check_violation; END IF;
  PERFORM 1 FROM gym_private.charges c WHERE c.tenant_id=tid AND c.member=mid
   AND c.id IN (SELECT (value->>'charge')::uuid FROM jsonb_array_elements(cmd->'allocations'))
   ORDER BY c.id FOR UPDATE;
  INSERT INTO gym_private.payments VALUES(tid,req,mid,total,d,stamp,target);
  FOR item IN SELECT value FROM jsonb_array_elements(cmd->'allocations') LOOP
   IF jsonb_typeof(item->'amountPaise') IS DISTINCT FROM 'string' OR item->>'amountPaise' !~ '^[1-9][0-9]{0,18}$'
    OR NOT EXISTS(SELECT FROM gym_private.charges c WHERE c.tenant_id=tid AND c.member=mid
     AND c.id=(item->>'charge')::uuid AND c.business_day<=d AND c.amount>=
      (item->>'amountPaise')::bigint+coalesce((SELECT sum(a.amount) FROM gym_private.allocations a
       WHERE a.tenant_id=tid AND a.charge=c.id AND NOT EXISTS(
        SELECT FROM gym_private.reversals r WHERE r.tenant_id=tid AND r.payment=a.payment)),0))
    THEN RAISE check_violation; END IF;
   INSERT INTO gym_private.allocations VALUES(tid,mid,req,(item->>'charge')::uuid,(item->>'amountPaise')::bigint);
  END LOOP;
  IF total<>(SELECT sum(amount) FROM gym_private.allocations WHERE tenant_id=tid AND payment=req)
   THEN RAISE check_violation; END IF;
  output:=jsonb_build_object('member',mid,'allocations',cmd->'allocations','replaces',target)
   ||jsonb_strip_nulls(jsonb_build_object('method',cmd->>'method','reference',cmd->>'reference'));
 WHEN 'reverse' THEN
  target:=(cmd->>'payment')::uuid;
  PERFORM 1 FROM gym_private.charges c JOIN gym_private.allocations a
   ON a.tenant_id=c.tenant_id AND c.id=a.charge WHERE c.tenant_id=tid AND a.payment=target
   ORDER BY c.id FOR UPDATE OF c;
  SELECT * INTO STRICT payment_row FROM gym_private.payments WHERE tenant_id=tid AND id=target FOR UPDATE;
  d:=today; total:=payment_row.amount;
  INSERT INTO gym_private.reversals VALUES(tid,req,payment_row.member,target,d,stamp,reason);
  output:=jsonb_build_object('member',payment_row.member,'payment',target,'reason',reason,'manualReview',true);
 ELSE
  IF op<>'expense' THEN
   target:=(cmd->>'expense')::uuid;
   SELECT * INTO STRICT expense_row FROM gym_private.expenses WHERE tenant_id=tid AND id=target AND amount IS NOT NULL;
   d:=expense_row.business_day;
   IF op='void' THEN category_name:=expense_row.category; END IF;
  END IF;
  INSERT INTO gym_private.expenses VALUES(tid,req,total,category_name,d,stamp,target,reason);
  output:=jsonb_build_object('category',category_name,'expense',target,'reason',reason);
 END CASE;
 output:=output||jsonb_build_object('op',op,'request',req,'date',d,'amountPaise',total::text,
    'mode',CASE WHEN EXISTS(SELECT FROM gym_private.approvals WHERE tenant_id=tid AND live) THEN 'LIVE' ELSE 'SYNTHETIC_ONLY' END,'activationChanged',false);
 INSERT INTO gym_private.events VALUES(tid,aid,req,op,digest,output,stamp);
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(tid,'WORKFORCE',aid,'GYM_'||op,'GYM_FINANCE',req,
   jsonb_strip_nulls(jsonb_build_object('request',req,'role',ctx->>'role','amountPaise',coalesce(total,expense_row.amount)::text,
   'original',target,'reasonCode',CASE WHEN op IN ('reverse','correct','void') THEN
    CASE WHEN reason IN ('DUPLICATE','WRONG_AMOUNT','WRONG_ENTRY','WRONG_CATEGORY') THEN reason ELSE 'OTHER' END END)));
 INSERT INTO public.security_events(correlation_id,event_type,operation,outcome,evidence_digest,occurred_at,tenant_id,actor_kind,actor_id)
 VALUES(req,'GYM_FINANCE',op,'SUCCESS',digest,stamp,tid,'WORKFORCE',aid);
 RETURN output;
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA gym_private FROM app_workforce_resolver;
