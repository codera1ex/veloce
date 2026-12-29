BEGIN;
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at)
VALUES(repeat('d0',32),repeat('f1',32),'00000000-0000-4000-a000-0000000000ca',1,'LOGIN',clock_timestamp()+interval '200 milliseconds');
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.phase2_claim_discovery(repeat('d0',32),'LOGIN')) THEN RAISE EXCEPTION 'fixture claim failed'; END IF;
 PERFORM pg_sleep(0.25);
 IF public.phase2_issue_member_session_bound(repeat('d0',32),'00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('d1',32),repeat('d2',32))
 THEN RAISE EXCEPTION 'expired discovery issued session'; END IF;
 IF public.phase2_issue_member_temporary_bound(repeat('d0',32),'00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('d3',32))
 THEN RAISE EXCEPTION 'expired discovery issued temporary proof'; END IF;
END $$;
RESET ROLE;
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at)
VALUES(repeat('d4',32),repeat('f1',32),'00000000-0000-4000-a000-0000000000ca',1,'LOGIN',clock_timestamp()+interval '1 minute');
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.phase2_claim_discovery(repeat('d4',32),'LOGIN')) THEN RAISE EXCEPTION 'fixture claim failed'; END IF;
 IF NOT public.phase2_issue_member_session_bound(repeat('d4',32),'00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('d5',32),repeat('d6',32)) THEN RAISE EXCEPTION 'valid final binding denied'; END IF;
 IF public.phase2_issue_member_session_bound(repeat('d4',32),'00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('d7',32),repeat('d8',32)) THEN RAISE EXCEPTION 'discovery issued twice'; END IF;
END $$;
ROLLBACK;

BEGIN;
UPDATE public.member_credentials SET must_change_password=true,temporary_expires_at=clock_timestamp()+interval '1 day' WHERE member_id='00000000-0000-4000-a000-0000000000a2';
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at)
VALUES(repeat('e0',32),repeat('f1',32),'00000000-0000-4000-a000-0000000000ca',1,'LOGIN',clock_timestamp()+interval '200 milliseconds');
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.phase2_claim_discovery(repeat('e0',32),'LOGIN')) THEN RAISE EXCEPTION 'temporary fixture claim failed'; END IF;
 PERFORM pg_sleep(.25);
 IF public.phase2_issue_member_temporary_bound(repeat('e0',32),'00000000-0000-4000-a000-0000000000a2','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('e1',32)) THEN RAISE EXCEPTION 'otherwise eligible temporary proof issued after deadline'; END IF;
END $$;
RESET ROLE;
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at)
VALUES(repeat('e2',32),repeat('f1',32),'00000000-0000-4000-a000-0000000000ca',1,'LOGIN',clock_timestamp()+interval '1 minute');
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.phase2_claim_discovery(repeat('e2',32),'LOGIN')) THEN RAISE EXCEPTION 'temporary fixture claim failed'; END IF;
 IF NOT public.phase2_issue_member_temporary_bound(repeat('e2',32),'00000000-0000-4000-a000-0000000000a2','00000000-0000-4000-a000-00000000000a',1,1,'00000000-0000-4000-a000-0000000000ca',1,repeat('e3',32)) THEN RAISE EXCEPTION 'valid temporary proof denied'; END IF;
END $$;
ROLLBACK;
