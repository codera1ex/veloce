-- Private synthetic installation only. Apply once as app_migrator in one transaction.
-- No application login can enroll a tenant, publish a version or add prior history.
CREATE SCHEMA gym_private;
REVOKE ALL ON SCHEMA gym_private FROM PUBLIC;
GRANT USAGE ON SCHEMA gym_private TO app_runtime,app_workforce_resolver;
GRANT CREATE ON SCHEMA gym_private TO app_workforce_resolver;

ALTER POLICY wf01_alias ON public.tenant_login_aliases WITH CHECK (
 tenant_id::text=current_setting('app.current_tenant_id',true) AND status='CURRENT' AND generation=1
 AND display_alias=canonical_alias AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.tenant_id=tenant_login_aliases.tenant_id
 AND canonical_alias='wf-'||left(encode(sha256(convert_to(i.tenant_id::text,'UTF8')),'hex'),21)
 ||CASE alias_type WHEN 'DOMAIN' THEN '.example.invalid' ELSE '' END)
);

CREATE TABLE gym_private.approvals (
 tenant_id uuid PRIMARY KEY, owner_id uuid NOT NULL, version_id uuid NOT NULL REFERENCES public.saas_plan_versions(id),
 FOREIGN KEY(tenant_id,owner_id) REFERENCES public.gym_users(tenant_id,id)
);
CREATE TABLE gym_private.events (
 tenant_id uuid NOT NULL REFERENCES gym_private.approvals, actor uuid NOT NULL, request uuid NOT NULL,
 operation text NOT NULL, fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 result jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,request), FOREIGN KEY(tenant_id,actor) REFERENCES public.gym_users(tenant_id,id)
);
CREATE INDEX member_history ON gym_private.events(tenant_id,(result->>'member'),operation);
CREATE TABLE gym_private.profiles (
 tenant_id uuid NOT NULL REFERENCES gym_private.approvals, member uuid NOT NULL,
 PRIMARY KEY(tenant_id,member), FOREIGN KEY(tenant_id,member) REFERENCES public.members(tenant_id,id)
);
CREATE TABLE gym_private.plans (
 tenant_id uuid NOT NULL REFERENCES gym_private.approvals, plan uuid NOT NULL, revision int NOT NULL CHECK(revision>0),
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 120),
 unit text NOT NULL CHECK(unit IN ('MONTHS','DAYS')), duration int NOT NULL CHECK(duration>0),
 paise bigint NOT NULL CHECK(paise>=0), active boolean NOT NULL, PRIMARY KEY(tenant_id,plan,revision)
);
CREATE TABLE gym_private.terms (
 tenant_id uuid NOT NULL, member uuid NOT NULL, plan uuid NOT NULL, revision int NOT NULL,
 starts date NOT NULL, ends date NOT NULL CHECK(ends>starts AND ends<=date '9999-12-31'),
 anchor int CHECK(anchor BETWEEN 1 AND 31), price bigint NOT NULL CHECK(price>0),
 kind text NOT NULL CHECK(kind IN ('INITIAL','EARLY_RENEWAL','LATE_RENEWAL')),
 prior_fixture boolean NOT NULL DEFAULT false,
 FOREIGN KEY(tenant_id,member) REFERENCES gym_private.profiles,
 FOREIGN KEY(tenant_id,plan,revision) REFERENCES gym_private.plans,
 EXCLUDE USING gist (tenant_id WITH =,member WITH =,daterange(starts,ends,'[)') WITH &&)
);

DO $$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['approvals','events','profiles','plans','terms'] LOOP
  EXECUTE format('ALTER TABLE gym_private.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('ALTER TABLE gym_private.%I FORCE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY scoped_read ON gym_private.%I FOR SELECT TO app_workforce_resolver USING(tenant_id::text=current_setting(''gym.scope'',true))',tab);
  EXECUTE format('GRANT SELECT ON gym_private.%I TO app_workforce_resolver',tab);
  IF tab<>'approvals' THEN
   EXECUTE format('CREATE POLICY scoped_append ON gym_private.%I FOR INSERT TO app_workforce_resolver WITH CHECK(tenant_id::text=current_setting(''gym.scope'',true))',tab);
   EXECUTE format('GRANT INSERT ON gym_private.%I TO app_workforce_resolver',tab);
  END IF;
 END LOOP;
END $$;
CREATE POLICY enroll ON gym_private.approvals FOR INSERT TO app_migrator WITH CHECK(true);
CREATE POLICY pending_only ON gym_private.terms AS RESTRICTIVE FOR INSERT TO app_workforce_resolver WITH CHECK(NOT prior_fixture);

GRANT SELECT,INSERT ON public.saas_selection_receipts,public.saas_subscriptions TO app_workforce_resolver;
GRANT SELECT(id,member_limit,staff_limit) ON public.saas_plan_versions TO app_workforce_resolver;
GRANT UPDATE(billing_status) ON public.tenants TO app_workforce_resolver;
CREATE POLICY gym_version ON public.saas_plan_versions FOR SELECT TO app_workforce_resolver
 USING(EXISTS(SELECT FROM gym_private.approvals WHERE version_id=id));
CREATE POLICY gym_sub ON public.saas_subscriptions FOR SELECT TO app_workforce_resolver USING(tenant_id::text=current_setting('gym.scope',true));
CREATE POLICY gym_select ON public.saas_subscriptions FOR INSERT TO app_workforce_resolver
 WITH CHECK(billing_status='PENDING_ACTIVATION' AND EXISTS(SELECT FROM gym_private.approvals a WHERE a.tenant_id=saas_subscriptions.tenant_id AND a.version_id=plan_version_id));
CREATE POLICY gym_replay ON public.saas_selection_receipts FOR SELECT TO app_workforce_resolver USING(tenant_id::text=current_setting('gym.scope',true));
CREATE POLICY gym_receipt ON public.saas_selection_receipts FOR INSERT TO app_workforce_resolver WITH CHECK(tenant_id::text=current_setting('gym.scope',true));
CREATE POLICY gym_pending ON public.tenants FOR UPDATE TO app_workforce_resolver
 USING(id::text=current_setting('gym.scope',true) AND billing_status='NO_PLAN' AND admin_status='NONE')
 WITH CHECK(billing_status='PENDING_ACTIVATION' AND EXISTS(SELECT FROM public.saas_subscriptions s WHERE s.tenant_id=tenants.id AND s.billing_status=tenants.billing_status));

GRANT SELECT(tenant_id,id,full_name,dob,phone,whatsapp_e164,archived_at,identity_version),
 INSERT(tenant_id,id,full_name,dob,phone,whatsapp_e164),UPDATE(full_name,dob,phone) ON public.members TO app_workforce_resolver;
CREATE POLICY gym_profile ON public.members FOR SELECT TO app_workforce_resolver USING(tenant_id::text=current_setting('gym.scope',true));
CREATE POLICY gym_register ON public.members FOR INSERT TO app_workforce_resolver WITH CHECK(tenant_id::text=current_setting('gym.scope',true) AND archived_at IS NULL);
CREATE POLICY gym_edit ON public.members FOR UPDATE TO app_workforce_resolver USING(tenant_id::text=current_setting('gym.scope',true) AND archived_at IS NULL)
 WITH CHECK(tenant_id::text=current_setting('gym.scope',true));

SET LOCAL ROLE app_member_resolver;
GRANT EXECUTE ON FUNCTION public.phase2_archive_member(text,uuid,text) TO app_workforce_resolver;
RESET ROLE;
CREATE POLICY gym_audit ON public.tenant_audit_logs FOR INSERT TO app_workforce_resolver
 WITH CHECK(tenant_id::text=current_setting('gym.scope',true) AND actor_kind='WORKFORCE'
 AND action IN ('GYM_register','GYM_edit','GYM_rename','GYM_review','GYM_assign','GYM_plan','GYM_select'));
SET LOCAL ROLE app_workforce_resolver;
-- Only these routines can access private rows. Never accept actor, role or tenant parameters.
CREATE FUNCTION gym_private.context(ref text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; v uuid;
BEGIN
 SELECT * INTO STRICT a FROM public.phase2_workforce_authority(ref);
 PERFORM set_config('gym.scope',a.tenant_id::text,true);
 PERFORM pg_advisory_xact_lock(hashtextextended(a.tenant_id::text,54));
 SELECT version_id INTO STRICT v FROM gym_private.approvals
 WHERE tenant_id=a.tenant_id AND (a.role='STAFF' OR owner_id=a.actor_id);
 RETURN jsonb_build_object('tenantId',a.tenant_id,'ownerId',a.actor_id,'role',a.role,'state',a.billing_status,'version',v);
END $$;
CREATE FUNCTION gym_private.selection(ref text, req uuid, ver uuid, digest text, sub uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ctx jsonb:=gym_private.context(ref); tid uuid:=(ctx->>'tenantId')::uuid; prior jsonb;
BEGIN
 IF ctx->>'role'<>'OWNER' THEN RAISE insufficient_privilege; END IF;
 SELECT jsonb_build_object('fingerprint',request_fingerprint,'subscriptionId',subscription_id)
 INTO prior FROM public.saas_selection_receipts WHERE tenant_id=tid AND request_ref=req;
 IF sub IS NULL THEN RETURN prior; END IF;
 IF prior IS NOT NULL OR ctx->>'state'<>'NO_PLAN' OR ver IS DISTINCT FROM (ctx->>'version')::uuid THEN RAISE insufficient_privilege; END IF;
 INSERT INTO public.saas_subscriptions(id,tenant_id,plan_version_id,policy_version,billing_status)
 VALUES(sub,tid,ver,'p3-fixed-days-v1','PENDING_ACTIVATION');
 UPDATE public.tenants SET billing_status='PENDING_ACTIVATION' WHERE id=tid AND billing_status='NO_PLAN';
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 INSERT INTO public.saas_selection_receipts(tenant_id,request_ref,subscription_id,request_fingerprint) VALUES(tid,req,sub,digest);
 INSERT INTO gym_private.events(tenant_id,actor,request,operation,fingerprint,result)
 VALUES(tid,(ctx->>'ownerId')::uuid,req,'SELECT_PLAN',digest,jsonb_build_object('subscriptionId',sub,'planVersionId',ver));
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(tid,'WORKFORCE',(ctx->>'ownerId')::uuid,'GYM_select','SUBSCRIPTION',sub,jsonb_build_object('request',req,'planVersion',ver));
 RETURN '{}'::jsonb;
END $$;

CREATE FUNCTION gym_private.operate(ref text, cmd jsonb) RETURNS jsonb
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
  output:=jsonb_build_object('role',ctx->>'role','keys',rights,'state',state,'today',today,'readOnly',false);
  IF owner_access OR 'members.view'=ANY(rights) THEN
   output:=output||jsonb_build_object('members',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',m.id,'revision',(SELECT count(*) FROM gym_private.events e WHERE e.tenant_id=tid
       AND e.result->>'member'=m.id::text AND e.operation IN ('register','rename','edit','archive')),'name',m.full_name,'archived',m.archived_at IS NOT NULL,
     'terms',coalesce((SELECT jsonb_agg(jsonb_build_object('start',t.starts,'end',t.ends,'name',pv.title,
        'pricePaise',t.price::text,'revision',t.revision,'kind',t.kind,'anchor',t.anchor,
        'status',CASE WHEN NOT t.prior_fixture THEN CASE WHEN t.ends<=today THEN 'LAPSED_UNACTIVATED' ELSE 'PENDING_ACTIVATION' END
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
     IF last_term.starts>today OR (NOT last_term.prior_fixture AND last_term.ends>today) THEN RAISE check_violation; END IF;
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
      'pricePaise',p.paise::text,'kind',kind_name,'status','PENDING_ACTIVATION','charge',jsonb_build_object('id',gen_random_uuid(),'mode','SYNTHETIC_ONLY','amountPaise',p.paise::text,'posted',false));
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
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gym_private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA gym_private TO app_runtime;
-- An AFTER INSERT guard lets Identity return its existing pending receipt
-- on username replay without consuming another seat.
CREATE FUNCTION gym_private.staff_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE capacity int;
BEGIN
 PERFORM set_config('gym.scope',NEW.tenant_id::text,true);
 IF NOT EXISTS(SELECT FROM gym_private.approvals WHERE tenant_id=NEW.tenant_id) THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text,54));
 SELECT v.staff_limit INTO capacity FROM public.saas_subscriptions s JOIN public.saas_plan_versions v ON v.id=s.plan_version_id
 WHERE s.tenant_id=NEW.tenant_id AND s.billing_status IN ('ACTIVE','GRACE_PERIOD') AND s.grace_ends_at>clock_timestamp();
 IF capacity IS NULL OR (SELECT count(*) FROM public.gym_users WHERE tenant_id=NEW.tenant_id AND role='STAFF' AND status<>'DEACTIVATED')>capacity THEN
  RAISE check_violation USING MESSAGE='Staff capacity unavailable';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION gym_private.staff_capacity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gym_private.staff_capacity() TO app_migrator;
RESET ROLE;
CREATE TRIGGER gym_staff_capacity AFTER INSERT ON public.gym_users
 FOR EACH ROW WHEN (NEW.role='STAFF') EXECUTE FUNCTION gym_private.staff_capacity();
REVOKE CREATE ON SCHEMA gym_private FROM app_workforce_resolver;
