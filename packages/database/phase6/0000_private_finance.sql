-- Apply once in a transaction after the private Phase 5 migrations.
-- All identifiers and foreign keys are local to the session's approved gym.
ALTER TABLE gym_private.terms ADD UNIQUE (tenant_id,member,starts,price);
CREATE TABLE gym_private.charges (
 tenant_id uuid NOT NULL, id uuid NOT NULL, member uuid NOT NULL, membership uuid NOT NULL,
 starts date NOT NULL, amount bigint NOT NULL CHECK(amount>0),
 business_day date NOT NULL, due date CHECK(due>=business_day), recorded_at timestamptz NOT NULL,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,membership), UNIQUE(tenant_id,member,starts),
 UNIQUE(tenant_id,member,id),
 FOREIGN KEY(tenant_id,membership) REFERENCES gym_private.events,
 FOREIGN KEY(tenant_id,member,starts,amount) REFERENCES gym_private.terms(tenant_id,member,starts,price)
);
-- Prior immutable synthetic assignment receipts have no agreed date. Retain the
-- balance separately from dated dues. Never invent a date or bill fixture terms.
CREATE POLICY migrate_receipts ON gym_private.events FOR SELECT TO app_migrator USING(true);
INSERT INTO gym_private.charges
 SELECT tenant_id,(result#>>'{charge,id}')::uuid,(result->>'member')::uuid,request,
 (result->>'start')::date,(result->>'pricePaise')::bigint,
 (recorded_at AT TIME ZONE 'Asia/Kolkata')::date,NULL,recorded_at
 FROM gym_private.events WHERE operation='assign';
DROP POLICY migrate_receipts ON gym_private.events;

CREATE TABLE gym_private.payments (
 tenant_id uuid NOT NULL, id uuid NOT NULL, member uuid NOT NULL, amount bigint NOT NULL CHECK(amount>0),
 business_day date NOT NULL, recorded_at timestamptz NOT NULL, replaces uuid,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,member,id), UNIQUE(tenant_id,replaces),
 FOREIGN KEY(tenant_id,member) REFERENCES gym_private.profiles,
 FOREIGN KEY(tenant_id,id) REFERENCES gym_private.events DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE gym_private.allocations (
 tenant_id uuid NOT NULL, member uuid NOT NULL, payment uuid NOT NULL, charge uuid NOT NULL,
 amount bigint NOT NULL CHECK(amount>0), PRIMARY KEY(tenant_id,payment,charge),
 FOREIGN KEY(tenant_id,member,payment) REFERENCES gym_private.payments(tenant_id,member,id),
 FOREIGN KEY(tenant_id,member,charge) REFERENCES gym_private.charges(tenant_id,member,id)
);
CREATE INDEX charge_allocations ON gym_private.allocations(tenant_id,charge);
CREATE TABLE gym_private.reversals (
 tenant_id uuid NOT NULL, id uuid NOT NULL, member uuid NOT NULL, payment uuid NOT NULL,
 business_day date NOT NULL, recorded_at timestamptz NOT NULL, reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 200),
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,payment), UNIQUE(tenant_id,member,payment),
 FOREIGN KEY(tenant_id,member,payment) REFERENCES gym_private.payments(tenant_id,member,id),
 FOREIGN KEY(tenant_id,id) REFERENCES gym_private.events DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE gym_private.payments ADD FOREIGN KEY(tenant_id,member,replaces)
 REFERENCES gym_private.reversals(tenant_id,member,payment);
-- A successor simultaneously voids its predecessor. A null amount is a terminal void.
CREATE TABLE gym_private.expenses (
 tenant_id uuid NOT NULL, id uuid NOT NULL, amount bigint CHECK(amount>0),
 category text NOT NULL CHECK(length(trim(category)) BETWEEN 1 AND 80),
 business_day date NOT NULL, recorded_at timestamptz NOT NULL, replaces uuid, reason text,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,replaces), UNIQUE(tenant_id,id,business_day),
 CHECK((replaces IS NULL AND reason IS NULL AND amount IS NOT NULL)
    OR (replaces IS NOT NULL AND reason IS NOT NULL AND length(trim(reason)) BETWEEN 1 AND 200)),
 FOREIGN KEY(tenant_id,replaces,business_day) REFERENCES gym_private.expenses(tenant_id,id,business_day),
 FOREIGN KEY(tenant_id,id) REFERENCES gym_private.events DEFERRABLE INITIALLY DEFERRED
);

DO $$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['charges','payments','allocations','reversals','expenses'] LOOP
  EXECUTE format('ALTER TABLE gym_private.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('ALTER TABLE gym_private.%I FORCE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY scoped_read ON gym_private.%I FOR SELECT TO app_workforce_resolver USING(tenant_id::text=current_setting(''gym.scope'',true))',tab);
  EXECUTE format('CREATE POLICY scoped_append ON gym_private.%I FOR INSERT TO app_workforce_resolver WITH CHECK(tenant_id::text=current_setting(''gym.scope'',true))',tab);
  EXECUTE format('GRANT SELECT,INSERT ON gym_private.%I TO app_workforce_resolver',tab);
 END LOOP;
END $$;
-- PostgreSQL requires an UPDATE privilege for FOR UPDATE. No changed row can pass.
GRANT UPDATE(id) ON gym_private.charges TO app_workforce_resolver;
CREATE POLICY lock_charge ON gym_private.charges FOR UPDATE TO app_workforce_resolver
 USING(tenant_id::text=current_setting('gym.scope',true)) WITH CHECK(false);
GRANT UPDATE(id) ON gym_private.payments TO app_workforce_resolver;
CREATE POLICY lock_payment ON gym_private.payments FOR UPDATE TO app_workforce_resolver
 USING(tenant_id::text=current_setting('gym.scope',true)) WITH CHECK(false);
GRANT INSERT ON public.security_events TO app_workforce_resolver;
CREATE POLICY gym_finance_audit ON public.security_events FOR INSERT TO app_workforce_resolver
 WITH CHECK(tenant_id::text=current_setting('gym.scope',true) AND actor_kind='WORKFORCE'
 AND event_type='GYM_FINANCE' AND outcome='SUCCESS' AND operation IN ('pay','reverse','expense','correct','void'));
ALTER POLICY gym_audit ON public.tenant_audit_logs WITH CHECK(
 tenant_id::text=current_setting('gym.scope',true) AND actor_kind='WORKFORCE'
 AND action IN ('GYM_register','GYM_edit','GYM_rename','GYM_review','GYM_assign','GYM_plan','GYM_select',
 'GYM_charge','GYM_pay','GYM_reverse','GYM_expense','GYM_correct','GYM_void'));
GRANT CREATE ON SCHEMA gym_private TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
ALTER FUNCTION gym_private.operate(text,jsonb) RENAME TO operations_v5;
REVOKE EXECUTE ON FUNCTION gym_private.operations_v5(text,jsonb) FROM app_runtime;

CREATE FUNCTION gym_private.finance_report(tid uuid,mid uuid,lo date,hi date,cutoff timestamptz)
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
 SELECT coalesce(jsonb_agg(jsonb_build_object('charge',id,'dueDate',due,'outstandingPaise',remaining::text)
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
REVOKE ALL ON FUNCTION gym_private.finance_report(uuid,uuid,date,date,timestamptz) FROM PUBLIC;

-- One statement is one transaction. The reviewed context serializes the tenant
-- before resolving current authority. Use fresh snapshots after lock waits.
CREATE FUNCTION gym_private.operate(ref text,cmd jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' SET datestyle='ISO, YMD' AS $$
DECLARE
 op text:=cmd->>'op'; ctx jsonb; tid uuid; aid uuid; mid uuid:=(cmd->>'member')::uuid;
 req uuid:=(cmd->>'request')::uuid; rights text[]; output jsonb; prior gym_private.events;
 digest text:=encode(sha256(convert_to(cmd::text,'UTF8')),'hex');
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
 SELECT * INTO prior FROM gym_private.events WHERE tenant_id=tid AND request=req;
 IF FOUND THEN
  IF prior.actor<>aid OR prior.fingerprint<>digest OR prior.operation<>op THEN RAISE unique_violation; END IF;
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
  IF jsonb_typeof(cmd->'allocations') IS DISTINCT FROM 'array' OR jsonb_array_length(cmd->'allocations')=0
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
REVOKE ALL ON FUNCTION gym_private.operate(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gym_private.operate(text,jsonb) TO app_runtime;
RESET ROLE;
REVOKE CREATE ON SCHEMA gym_private FROM app_workforce_resolver;
