BEGIN;
SET LOCAL ROLE app_platform_admin;
DO $$ BEGIN
 IF NOT public.phase2_transition_tenant_restriction(repeat('8',64),'00000000-0000-4000-a000-00000000000a','NONE','LOCKED',repeat('ab',32)) THEN RAISE EXCEPTION 'restriction failed'; END IF;
 IF NOT public.phase2_transition_tenant_restriction(repeat('8',64),'00000000-0000-4000-a000-00000000000a','LOCKED','NONE',repeat('ab',32)) THEN RAISE EXCEPTION 'unlock failed'; END IF;
END $$;
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.phase2_member_authority(repeat('1',64))) OR EXISTS(SELECT FROM public.phase2_workforce_authority(repeat('4',64))) THEN RAISE EXCEPTION 'old family resurrected upon unlock'; END IF;
 IF NOT EXISTS(SELECT FROM public.phase2_member_authority(repeat('3',64))) THEN RAISE EXCEPTION 'other gym revoked'; END IF;
END $$;
ROLLBACK;
BEGIN;
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF public.phase2_archive_member(repeat('4',64),'00000000-0000-4000-a000-0000000000b1',repeat('ab',32)) THEN RAISE EXCEPTION 'foreign archived'; END IF;
 IF NOT public.phase2_archive_member(repeat('4',64),'00000000-0000-4000-a000-0000000000a1',repeat('ab',32)) THEN RAISE EXCEPTION 'archive failed'; END IF;
END $$;
RESET ROLE;
-- Even a synthetic administrative clearance cannot resurrect prior family.
UPDATE public.members SET archived_at=NULL WHERE id='00000000-0000-4000-a000-0000000000a1';
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.phase2_member_authority(repeat('1',64))) THEN RAISE EXCEPTION 'archived family resurrected'; END IF;
 IF NOT EXISTS(SELECT FROM public.phase2_member_authority(repeat('2',64))) THEN RAISE EXCEPTION 'sibling member revoked'; END IF;
END $$;
ROLLBACK;
