BEGIN;
SET LOCAL ROLE app_runtime;
DO $$
DECLARE r uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); c text:=repeat('ab',32); challenge text:=repeat('ac',32);
BEGIN
 PERFORM public.phase2_workforce_recovery_request(r,'00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa2');
 PERFORM public.phase2_workforce_recovery_request(r2,'00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa2');
 IF NOT public.phase2_workforce_issue_assisted(repeat('4',64),r,'signed-one-use-fixture',c,'00000000-0000-4000-a000-000000000aa2') THEN RAISE EXCEPTION 'issue denied'; END IF;
 IF public.phase2_workforce_issue_assisted(repeat('4',64),r2,'signed-one-use-fixture',repeat('ad',32),'00000000-0000-4000-a000-000000000aa2') THEN RAISE EXCEPTION 'evidence replay'; END IF;
 IF public.phase2_workforce_verify_assisted_typed(r,c,challenge,'STAFF_SETUP_CODE') THEN RAISE EXCEPTION 'setup tag accepted reset'; END IF;
 IF public.phase2_workforce_verify_assisted_typed(r,repeat('ef',32),challenge,'STAFF_RESET_CODE') THEN RAISE EXCEPTION 'wrong code'; END IF;
 IF NOT public.phase2_workforce_verify_assisted_typed(r,c,challenge,'STAFF_RESET_CODE') THEN RAISE EXCEPTION 'valid reset rejected'; END IF;
 IF public.phase2_workforce_complete_assisted_typed(challenge,repeat('x',100),'STAFF_SETUP_CHALLENGE') THEN RAISE EXCEPTION 'wrong completion tag accepted'; END IF;
 IF NOT public.phase2_workforce_complete_assisted_typed(challenge,repeat('x',100),'STAFF_RESET_CHALLENGE') THEN RAISE EXCEPTION 'valid completion rejected'; END IF;
END $$;
DO $$
DECLARE r uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); claim record; prep record; cipher text:='v1.'||repeat('a',95);
BEGIN
 PERFORM public.phase2_owner_recovery_request(r,'b@example.invalid');
 SELECT * INTO claim FROM public.phase2_claim_owner_delivery(l);
 IF claim.receipt IS DISTINCT FROM r OR claim.lease_id IS DISTINCT FROM l THEN RAISE EXCEPTION 'mail queue not claimed'; END IF;
 SELECT * INTO prep FROM public.phase2_prepare_owner_delivery(r,l,repeat('bc',32),cipher);
 IF prep.recipient IS DISTINCT FROM 'b@example.invalid' OR prep.sealed_token IS DISTINCT FROM cipher THEN RAISE EXCEPTION 'mail prepare'; END IF;
 SELECT * INTO prep FROM public.phase2_prepare_owner_delivery(r,l,repeat('bd',32),'v1.'||repeat('b',95));
 IF prep.sealed_token IS DISTINCT FROM cipher THEN RAISE EXCEPTION 'mail token changed on retry'; END IF;
 IF public.phase2_finish_owner_delivery(r,gen_random_uuid(),true) THEN RAISE EXCEPTION 'wrong lease acknowledged'; END IF;
 IF NOT public.phase2_finish_owner_delivery(r,l,true) THEN RAISE EXCEPTION 'delivery ack denied'; END IF;
 IF public.phase2_finish_owner_delivery(r,l,true) THEN RAISE EXCEPTION 'stale delivery ack'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.security_events WHERE event_type='EVT-002' AND operation='RECOVERY_REQUEST' AND actor_id IS NULL AND tenant_id IS NULL)<>3 THEN RAISE EXCEPTION 'receipt evidence incomplete'; END IF;
 IF (SELECT count(*) FROM public.security_events WHERE event_type='EVT-002' AND operation='RECOVERY_VERIFY' AND outcome='DENIED')<2 THEN RAISE EXCEPTION 'denial evidence missing'; END IF;
 IF NOT EXISTS(SELECT FROM public.security_events WHERE event_type='EVT-002' AND operation='RECOVERY_ISSUE' AND outcome='DENIED' AND actor_id IS NULL) THEN RAISE EXCEPTION 'issue denial evidence missing'; END IF;
 IF (SELECT count(*) FROM public.assisted_evidence_consumptions)<>1 THEN RAISE EXCEPTION 'one-use evidence mismatch'; END IF;
 IF EXISTS(SELECT FROM public.owner_recovery_delivery WHERE state='DELIVERED' AND (sealed_token IS NOT NULL OR recipient IS NOT NULL OR link_hash IS NOT NULL)) THEN RAISE EXCEPTION 'delivery payload retained'; END IF;
END $$;
-- Maintenance may purge expired pending receipts, but not security or proof evidence.
INSERT INTO public.member_recovery_requests(receipt,tenant_id,actor_id,created_at,expires_at)
 VALUES('00000000-0000-4000-a000-0000000000ff',NULL,NULL,now()-interval '20 minutes',now()-interval '5 minutes');
SET LOCAL ROLE app_worker;
SELECT public.phase2_cleanup_member_recovery();
SELECT public.phase2_cleanup_workforce_recovery();
RESET ROLE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.member_recovery_requests WHERE receipt='00000000-0000-4000-a000-0000000000ff') THEN RAISE EXCEPTION 'expired pending recovery retained'; END IF;
 IF (SELECT count(*) FROM public.assisted_evidence_consumptions)<>1 THEN RAISE EXCEPTION 'maintenance deleted evidence'; END IF;
END $$;
ROLLBACK;
SELECT 'PASS recovery evidence, signed-proof replay, purpose tags and durable mailbox fenced dispatch';
