-- Run only after all phase 2 auth migrations in fresh disposable DB.
BEGIN;
INSERT INTO public.platform_users(id,email,recovery_policy_ref,password_hash,enrollment_state,credential_version,is_active)
 VALUES('00000000-0000-4000-a000-0000000009a1','p5-fixture@example.invalid','synthetic-custody','synthetic-only','PENDING',1,true);
SET LOCAL ROLE app_platform_admin;
DO $$
DECLARE aid uuid='00000000-0000-4000-a000-0000000009a1'; c bigint=floor(extract(epoch FROM clock_timestamp())/30)::bigint;
 codes text[]=ARRAY[repeat('a',64),repeat('b',64),repeat('c',64),repeat('d',64),repeat('e',64),repeat('f',64),repeat('1',64),repeat('2',64)];
BEGIN
 IF NOT public.phase2_admin_begin_enrollment(aid,repeat('3',64),'BOOTSTRAP',clock_timestamp()+interval '5 minutes',repeat('4',64),'v1.'||repeat('A',64)) THEN RAISE EXCEPTION 'bootstrap failed'; END IF;
 IF public.phase2_admin_begin_enrollment(aid,repeat('3',64),'BOOTSTRAP',clock_timestamp()+interval '5 minutes',repeat('5',64),'v1.'||repeat('A',64)) THEN RAISE EXCEPTION 'independent proof replay accepted'; END IF;
 FOR i IN 1..5 LOOP
   IF public.phase2_admin_complete_enrollment(repeat('4',64),null,ARRAY[]::text[]) THEN RAISE EXCEPTION 'incorrect TOTP accepted'; END IF;
 END LOOP;
 IF public.phase2_admin_complete_enrollment(repeat('4',64),c,codes) THEN RAISE EXCEPTION 'exhausted stage reused'; END IF;
 IF NOT public.phase2_admin_begin_enrollment(aid,repeat('6',64),'BOOTSTRAP',clock_timestamp()+interval '5 minutes',repeat('7',64),'v1.'||repeat('A',64)) THEN RAISE EXCEPTION 'fresh proof refused'; END IF;
 IF NOT public.phase2_admin_complete_enrollment(repeat('7',64),c,codes) THEN RAISE EXCEPTION 'enrollment failed'; END IF;
 IF public.phase2_admin_complete_enrollment(repeat('7',64),c,codes) THEN RAISE EXCEPTION 'enrollment stage replay accepted'; END IF;
 IF public.phase2_admin_begin_recovery(aid,repeat('8',64),'RECOVERY_CODE',clock_timestamp()+interval '5 minutes',repeat('9',64),repeat('0',64)) THEN RAISE EXCEPTION 'wrong recovery code accepted'; END IF;
 IF NOT public.phase2_admin_begin_recovery(aid,repeat('8',64),'RECOVERY_CODE',clock_timestamp()+interval '5 minutes',codes[1],repeat('0',64)) THEN RAISE EXCEPTION 'verified recovery failed'; END IF;
 IF public.phase2_admin_begin_recovery(aid,repeat('8',64),'RECOVERY_CODE',clock_timestamp()+interval '5 minutes',codes[1],repeat('5',64)) THEN RAISE EXCEPTION 'recovery replay accepted'; END IF;
 IF public.phase2_admin_begin_enrollment(aid,repeat('9',64),'REENROLLMENT',clock_timestamp()+interval '5 minutes',repeat('5',64),'v1.'||repeat('A',64)) THEN RAISE EXCEPTION 'reenrolled before password reset'; END IF;
 IF NOT public.phase2_admin_complete_recovery(repeat('0',64),'$argon2id$v=19$m=65536,t=3,p=1$'||repeat('A',22)||'$'||repeat('A',43)) THEN RAISE EXCEPTION 'reset failed'; END IF;
 IF public.phase2_admin_complete_recovery(repeat('0',64),'$argon2id$v=19$m=65536,t=3,p=1$'||repeat('A',22)||'$'||repeat('A',43)) THEN RAISE EXCEPTION 'reset replay accepted'; END IF;
 IF NOT public.phase2_admin_begin_enrollment(aid,repeat('9',64),'REENROLLMENT',clock_timestamp()+interval '5 minutes',repeat('5',64),'v1.'||repeat('A',64)) THEN RAISE EXCEPTION 'reenrollment refused'; END IF;
 IF NOT public.phase2_admin_complete_enrollment(repeat('5',64),c,codes) THEN RAISE EXCEPTION 'reenrollment failed'; END IF;
 IF public.phase2_admin_begin_recovery(aid,repeat('c1',32),'EMERGENCY_RECOVERY',clock_timestamp()+interval '5 minutes',codes[1],repeat('c2',32)) THEN RAISE EXCEPTION 'mixed emergency and code accepted'; END IF;
 IF NOT public.phase2_admin_begin_recovery(aid,repeat('c1',32),'EMERGENCY_RECOVERY',clock_timestamp()+interval '5 minutes',null,repeat('c2',32)) THEN RAISE EXCEPTION 'verified emergency proof refused'; END IF;
END $$;
RESET ROLE;
DO $$
BEGIN
 IF (SELECT enrollment_state FROM public.platform_users WHERE id='00000000-0000-4000-a000-0000000009a1')<>'REENROLLMENT' THEN RAISE EXCEPTION 'emergency did not clear factors'; END IF;
 IF (SELECT recovery_code_hashes IS NOT NULL OR mfa_secret_enc IS NOT NULL FROM public.platform_users WHERE id='00000000-0000-4000-a000-0000000009a1') THEN RAISE EXCEPTION 'factor material survived authorized recovery'; END IF;
 IF has_function_privilege('app_runtime','public.phase2_admin_begin_enrollment(uuid,text,text,timestamptz,text,text)','EXECUTE') THEN RAISE EXCEPTION 'gym role can invoke Admin enrollment'; END IF;
END $$;
ROLLBACK;
