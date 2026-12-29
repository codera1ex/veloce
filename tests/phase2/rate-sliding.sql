BEGIN;
-- Five attempts spanning current fixed-window boundaries must stay in one sliding interval.
INSERT INTO public.auth_rate_events(domain,purpose,keyed_bucket,occurred_at)
 SELECT 'MEMBER','LOGIN','id:'||repeat('a1',32),clock_timestamp()-interval '14 minutes' FROM generate_series(1,5);
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF public.phase2_rate_take('MEMBER','LOGIN',repeat('a2',32),repeat('a1',32),NULL) THEN RAISE EXCEPTION 'sliding budget reset early'; END IF;
 FOR i IN 1..30 LOOP
   IF NOT public.phase2_rate_take('MEMBER','DISCOVERY',lpad(to_hex(i),64,'0'),lpad(to_hex(i+64),64,'0'),repeat('a3',32)) THEN RAISE EXCEPTION 'selector fixture failed'; END IF;
 END LOOP;
 IF public.phase2_rate_take('MEMBER','DISCOVERY',repeat('a4',32),repeat('a5',32),repeat('a3',32)) THEN RAISE EXCEPTION 'selector cross-IP budget bypassed'; END IF;
END $$;
ROLLBACK;
