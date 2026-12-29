-- Preserve the existing entry point, ownership and grants. No history updates.
GRANT CREATE ON SCHEMA gym_private TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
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
  output:=jsonb_build_object('member',mid,'allocations',cmd->'allocations','replaces',target);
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
    'mode','SYNTHETIC_ONLY','activationChanged',false);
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
