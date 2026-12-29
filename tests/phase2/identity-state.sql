-- Only one state changes for the selected fixture per independent test.
UPDATE public.gym_users SET permission_version=permission_version+1 WHERE id='00000000-0000-4000-a000-000000000aa2';
UPDATE public.gym_users SET status='PENDING_SETUP' WHERE id='00000000-0000-4000-a000-000000000bb2';
