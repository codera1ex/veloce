UPDATE public.gym_users SET permission_version=1 WHERE id='00000000-0000-4000-a000-000000000aa2';
UPDATE public.gym_users SET status='ACTIVE' WHERE id='00000000-0000-4000-a000-000000000bb2';
UPDATE public.tenants SET billing_status='EXPIRED' WHERE id='00000000-0000-4000-a000-00000000000a';
UPDATE public.tenants SET admin_status='LOCKED' WHERE id='00000000-0000-4000-a000-00000000000b';
UPDATE public.member_credentials SET must_change_password=true,temporary_expires_at=now()+interval '1 day' WHERE member_id='00000000-0000-4000-a000-0000000000a2';
UPDATE public.platform_users SET enrollment_state='REENROLLMENT';
