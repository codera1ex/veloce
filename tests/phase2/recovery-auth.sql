BEGIN;
SET LOCAL ROLE app_runtime;
DO $$
DECLARE receipt uuid:=gen_random_uuid(); wrong text:=repeat('a',64); right_code text:=repeat('b',64); challenge text:=repeat('c',64);
BEGIN
 PERFORM public.phase2_member_recovery_request(receipt,'00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-0000000000a1');
 IF public.phase2_member_issue_assisted(repeat('4',64),receipt,'fixture-verified',right_code,'00000000-0000-4000-a000-0000000000a2') THEN RAISE EXCEPTION 'wrong target path accepted'; END IF;
 IF NOT public.phase2_member_issue_assisted(repeat('4',64),receipt,'fixture-verified',right_code,'00000000-0000-4000-a000-0000000000a1') THEN RAISE EXCEPTION 'issue failed'; END IF;
 IF public.phase2_member_verify_assisted(receipt,wrong,challenge) THEN RAISE EXCEPTION 'bad proof accepted'; END IF;
 IF NOT public.phase2_member_verify_assisted(receipt,right_code,challenge) THEN RAISE EXCEPTION 'correct proof rejected'; END IF;
 IF public.phase2_member_verify_assisted(receipt,right_code,repeat('d',64)) THEN RAISE EXCEPTION 'proof replay'; END IF;
 IF NOT public.phase2_member_complete_assisted(challenge,repeat('x',100)) THEN RAISE EXCEPTION 'completion denied'; END IF;
 IF public.phase2_member_complete_assisted(challenge,repeat('y',100)) THEN RAISE EXCEPTION 'completion replay'; END IF;
 IF EXISTS(SELECT FROM public.phase2_member_authority(repeat('1',64))) THEN RAISE EXCEPTION 'stale login'; END IF;
END $$;
DO $$
DECLARE receipt uuid:=gen_random_uuid(); other_receipt uuid:=gen_random_uuid(); right_code text:=repeat('6a',32); challenge text:=repeat('6b',32);
BEGIN
 PERFORM public.phase2_workforce_recovery_request(receipt,'00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa2');
 IF NOT public.phase2_workforce_issue_assisted(repeat('4',64),receipt,'fixture-proof',right_code,'00000000-0000-4000-a000-000000000aa2') THEN RAISE EXCEPTION 'staff issue failed'; END IF;
 PERFORM public.phase2_workforce_recovery_request(other_receipt,'00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa2');
 FOR i IN 1..5 LOOP
 IF public.phase2_workforce_verify_assisted(receipt,repeat('e0',32),challenge) THEN RAISE EXCEPTION 'wrong proof accepted'; END IF;
 END LOOP;
 IF public.phase2_workforce_verify_assisted(receipt,right_code,challenge) THEN RAISE EXCEPTION 'attempt budget bypass'; END IF;
 IF NOT public.phase2_workforce_issue_assisted(repeat('4',64),other_receipt,'fixture-proof-2',repeat('6c',32),'00000000-0000-4000-a000-000000000aa2') THEN RAISE EXCEPTION 'verified reissue denied'; END IF;
 IF NOT public.phase2_workforce_verify_assisted(other_receipt,repeat('6c',32),challenge) THEN RAISE EXCEPTION 'staff proof denied'; END IF;
 IF NOT public.phase2_workforce_complete_assisted(challenge,repeat('x',100)) THEN RAISE EXCEPTION 'staff reset denied'; END IF;
 IF EXISTS(SELECT FROM public.phase2_workforce_authority(repeat('6',64))) THEN RAISE EXCEPTION 'stale staff access'; END IF;
END $$;
RESET ROLE;
UPDATE public.tenants SET billing_status='EXPIRED' WHERE id='00000000-0000-4000-a000-00000000000a';
UPDATE public.member_credentials SET must_change_password=true,temporary_expires_at=clock_timestamp()+interval '10 minutes' WHERE member_id='00000000-0000-4000-a000-0000000000a2';
SET LOCAL ROLE app_runtime;
DO $$
BEGIN
 PERFORM public.phase2_issue_discovery('gym-a',repeat('6f',32),repeat('6e',32),'LOGIN');
 IF NOT EXISTS(SELECT FROM public.phase2_claim_discovery(repeat('6e',32),'LOGIN')) THEN RAISE EXCEPTION 'fixture discovery failed'; END IF;
 IF NOT public.phase2_issue_member_temporary_bound(repeat('6e',32),'00000000-0000-4000-a000-0000000000a2','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('6d',32)) THEN RAISE EXCEPTION 'expired SaaS credential-only exchange denied'; END IF;
 IF NOT public.phase2_complete_member_temp_candidate(repeat('6d',32),repeat('z',100)) THEN RAISE EXCEPTION 'temporary completion denied'; END IF;
 IF public.phase2_complete_member_temp_candidate(repeat('6d',32),repeat('z',100)) THEN RAISE EXCEPTION 'temporary replay accepted'; END IF;
 IF EXISTS(SELECT FROM public.phase2_member_authority(repeat('2',64))) THEN RAISE EXCEPTION 'old temporary session remains'; END IF;
END $$;
DO $$
DECLARE r uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); r3 uuid:=gen_random_uuid(); proof text:=repeat('6e',32);
BEGIN
 PERFORM public.phase2_owner_recovery_request(r,'a@example.invalid');
 IF public.phase2_owner_issue_reset(r,proof) IS DISTINCT FROM 'a@example.invalid' THEN RAISE EXCEPTION 'verified mailbox missing'; END IF;
 PERFORM public.phase2_owner_recovery_request(r2,'a@example.invalid');
 IF public.phase2_owner_issue_reset(r2,repeat('6f',32)) IS NOT NULL THEN RAISE EXCEPTION 'public request replaced issued link'; END IF;
 PERFORM public.phase2_owner_recovery_request(r3,'unknown@example.invalid');
 IF public.phase2_owner_issue_reset(r3,repeat('7a',32)) IS NOT NULL THEN RAISE EXCEPTION 'unknown mailbox resolved'; END IF;
 IF NOT public.phase2_owner_complete_reset(proof,repeat('x',100)) THEN RAISE EXCEPTION 'owner completion denied'; END IF;
 IF public.phase2_owner_complete_reset(proof,repeat('z',100)) THEN RAISE EXCEPTION 'owner replay accepted'; END IF;
 IF EXISTS(SELECT FROM public.phase2_workforce_authority(repeat('4',64))) THEN RAISE EXCEPTION 'owner old family remains'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.member_credentials WHERE member_id='00000000-0000-4000-a000-0000000000a1' AND credential_version=2) THEN RAISE EXCEPTION 'version unchanged'; END IF;
 IF EXISTS(SELECT FROM public.member_families WHERE actor_id='00000000-0000-4000-a000-0000000000a1' AND revoked_at IS NULL) THEN RAISE EXCEPTION 'families not revoked'; END IF;
END $$;
ROLLBACK;
SELECT 'PASS recovery code, wrong attempt, challenge, completion, revocation and replay';
