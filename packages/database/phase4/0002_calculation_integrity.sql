-- Canonical persisted millisecond timestamps align with the approved wire/Date representation.
ALTER TABLE public.saas_subscription_periods ADD CONSTRAINT period_millisecond_precision CHECK(
 starts_at=date_trunc('milliseconds',starts_at) AND ends_at=date_trunc('milliseconds',ends_at));
ALTER TABLE public.saas_subscriptions ADD CONSTRAINT projection_millisecond_precision CHECK(
 (current_period_end IS NULL OR current_period_end=date_trunc('milliseconds',current_period_end)) AND
 (grace_ends_at IS NULL OR grace_ends_at=date_trunc('milliseconds',grace_ends_at)));
--> statement-breakpoint
-- Existing historical cross-table version reconciliation requires an authorized read/maintenance review.
-- No forced-RLS owner read is treated as proof; the following constraint applies to new inserts.
-- Invoker-only ordinary data integrity check; no definer authority, grants or publication.
CREATE FUNCTION public.phase4_period_matches_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cycle text;
BEGIN
 IF NEW.source='OFFLINE_RECEIPT' THEN
  SELECT billing_option INTO cycle FROM public.saas_plan_versions WHERE id=NEW.plan_version_id;
  IF cycle IS NULL OR NEW.ends_at<>(NEW.starts_at+(CASE cycle WHEN 'MONTHLY' THEN interval '720 hours' ELSE interval '8760 hours' END)) THEN
   RAISE EXCEPTION 'Offline period duration must match plan version' USING ERRCODE='23514';
  END IF;
 END IF; RETURN NEW;
END; $$;
CREATE TRIGGER phase4_period_matches_version BEFORE INSERT ON public.saas_subscription_periods FOR EACH ROW EXECUTE FUNCTION public.phase4_period_matches_version();
REVOKE ALL ON FUNCTION public.phase4_period_matches_version() FROM PUBLIC;
