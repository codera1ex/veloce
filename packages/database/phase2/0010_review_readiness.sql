-- Exact reviewed migration generation required by the opt-in API.
ALTER TABLE public.phase2_identity_version DROP CONSTRAINT phase2_identity_version_generation_check;
UPDATE public.phase2_identity_version SET generation=3;
ALTER TABLE public.phase2_identity_version ADD CHECK(generation=3);
