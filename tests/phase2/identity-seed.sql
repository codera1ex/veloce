\getenv selector_digest PH2_FIXTURE_SELECTOR_DIGEST
REVOKE CREATE ON SCHEMA public FROM app_member_resolver,app_workforce_resolver,app_platform_resolver,app_discovery_resolver,app_alias_writer,app_auth_throttle;
INSERT INTO public.tenants(id,alias_version,name,billing_status,admin_status) VALUES
 ('00000000-0000-4000-a000-00000000000a',1,'Synthetic Gym A','ACTIVE','NONE'),('00000000-0000-4000-a000-00000000000b',1,'Synthetic Gym B','ACTIVE','NONE');
INSERT INTO public.members(id,tenant_id,whatsapp_e164,full_name) VALUES
 ('00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-00000000000a','+9990001','Synthetic A1'),('00000000-0000-4000-a000-0000000000a2','00000000-0000-4000-a000-00000000000a','+9990002','Synthetic A2'),('00000000-0000-4000-a000-0000000000b1','00000000-0000-4000-a000-00000000000b','+9990001','Synthetic B1');
INSERT INTO public.member_credentials(tenant_id,member_id,password_hash,credential_version,password_changed_at,must_change_password)
 SELECT tenant_id,id,'NONAUTHENTICATING_FIXTURE',1,now(),false FROM public.members;
INSERT INTO public.gym_users(id,tenant_id,role,normalized_email,email_verified_at,normalized_username,permission_version,status,password_hash,credential_version)
 VALUES ('00000000-0000-4000-a000-000000000aa1','00000000-0000-4000-a000-00000000000a','OWNER','a@example.invalid',now(),NULL,1,'ACTIVE','NONAUTHENTICATING_FIXTURE',1),
 ('00000000-0000-4000-a000-000000000bb1','00000000-0000-4000-a000-00000000000b','OWNER','b@example.invalid',now(),NULL,1,'ACTIVE','NONAUTHENTICATING_FIXTURE',1),
 ('00000000-0000-4000-a000-000000000aa2','00000000-0000-4000-a000-00000000000a','STAFF',NULL,NULL,'staff',1,'ACTIVE','NONAUTHENTICATING_FIXTURE',1),
 ('00000000-0000-4000-a000-000000000bb2','00000000-0000-4000-a000-00000000000b','STAFF',NULL,NULL,'staff',1,'ACTIVE','NONAUTHENTICATING_FIXTURE',1);
INSERT INTO public.platform_users(id,email,recovery_policy_ref,password_hash,mfa_secret_enc,recovery_code_hashes,enrollment_state,credential_version,is_active)
 VALUES ('00000000-0000-4000-a000-000000000ad1','admin@example.invalid','fixture','NONAUTHENTICATING_FIXTURE','FIXTURE',ARRAY['FIXTURE'],'ENROLLED',1,true);
INSERT INTO public.tenant_login_aliases(id,tenant_id,alias_type,display_alias,canonical_alias,status,generation) VALUES
 ('00000000-0000-4000-a000-0000000000ca','00000000-0000-4000-a000-00000000000a','CODE','gym-a','gym-a','CURRENT',1),('00000000-0000-4000-a000-0000000000da','00000000-0000-4000-a000-00000000000a','DOMAIN','gym-a.example.invalid','gym-a.example.invalid','CURRENT',1),
 ('00000000-0000-4000-a000-0000000000cb','00000000-0000-4000-a000-00000000000b','CODE','gym-b','gym-b','CURRENT',1),('00000000-0000-4000-a000-0000000000db','00000000-0000-4000-a000-00000000000b','DOMAIN','gym-b.example.invalid','gym-b.example.invalid','CURRENT',1);
INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f1','00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1');
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1',repeat('1',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f1',1,now(),now()+interval '1 day');
INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f2','00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a2');
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a2',repeat('2',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f2',1,now(),now()+interval '1 day');
INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f3','00000000-0000-4000-a000-00000000000b','MEMBER','00000000-0000-4000-a000-0000000000b1');
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000b','MEMBER','00000000-0000-4000-a000-0000000000b1',repeat('3',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f3',1,now(),now()+interval '1 day');
INSERT INTO public.workforce_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f4','00000000-0000-4000-a000-00000000000a','OWNER','00000000-0000-4000-a000-000000000aa1');
INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000a','OWNER','00000000-0000-4000-a000-000000000aa1',repeat('4',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f4',1,now(),now()+interval '1 day');
INSERT INTO public.workforce_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f5','00000000-0000-4000-a000-00000000000b','OWNER','00000000-0000-4000-a000-000000000bb1');
INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000b','OWNER','00000000-0000-4000-a000-000000000bb1',repeat('5',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f5',1,now(),now()+interval '1 day');
INSERT INTO public.workforce_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f6','00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa2');
INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa2',repeat('6',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f6',1,now(),now()+interval '1 day');
INSERT INTO public.workforce_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f7','00000000-0000-4000-a000-00000000000b','STAFF','00000000-0000-4000-a000-000000000bb2');
INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,issued_at,expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000b','STAFF','00000000-0000-4000-a000-000000000bb2',repeat('7',64),'ACCESS',1,1,'00000000-0000-4000-a000-0000000000f7',1,now(),now()+interval '1 day');
INSERT INTO public.platform_families(id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-0000000000f8','SUPER_ADMIN','00000000-0000-4000-a000-000000000ad1');
INSERT INTO public.platform_sessions(actor_type,actor_id,token_hash,purpose,credential_version,mfa_verified_at,family_id,generation,issued_at,expires_at)
 VALUES ('SUPER_ADMIN','00000000-0000-4000-a000-000000000ad1',repeat('8',64),'ACCESS',1,now(),'00000000-0000-4000-a000-0000000000f8',1,now(),now()+interval '1 day');
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at) VALUES(repeat('a',64),:'selector_digest','00000000-0000-4000-a000-0000000000ca',1,'LOGIN',now()+interval '1 day');
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at) VALUES(repeat('b',64),:'selector_digest',NULL,0,'LOGIN',now()+interval '1 day');
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at) VALUES(repeat('c',64),:'selector_digest','00000000-0000-4000-a000-0000000000ca',1,'RECOVERY',now()+interval '1 day');
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at) VALUES(repeat('d',64),:'selector_digest','00000000-0000-4000-a000-0000000000ca',2,'LOGIN',now()+interval '1 day');
DO $$ BEGIN
 BEGIN INSERT INTO public.member_credentials(tenant_id,member_id,password_hash,credential_version,must_change_password,temporary_expires_at)
 VALUES ('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-0000000000b1','fixture',1,true,now()+interval '1 day'); RAISE EXCEPTION 'foreign key accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN INSERT INTO public.staff_permission_grants(tenant_id,staff_id,owner_id,permission_key)
 VALUES ('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa2','00000000-0000-4000-a000-000000000bb1','members.view'); RAISE EXCEPTION 'foreign issuer accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) SELECT '00000000-0000-4000-a000-0000000000f9',tenant_id,actor_type,actor_id FROM public.member_sessions WHERE token_hash=repeat('1',64);
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at,revoked_at)
 SELECT tenant_id,actor_type,actor_id,repeat('9',64),'ACCESS',credential_version,identity_version,'00000000-0000-4000-a000-0000000000f9',1,now(),now()+interval '1 day',now()
 FROM public.member_sessions WHERE token_hash=repeat('1',64);
INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) SELECT '00000000-0000-4000-a000-0000000000f0',tenant_id,actor_type,actor_id FROM public.member_sessions WHERE token_hash=repeat('1',64);
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at)
 SELECT tenant_id,actor_type,actor_id,repeat('0',64),'ACCESS',credential_version+1,identity_version,'00000000-0000-4000-a000-0000000000f0',1,now(),now()+interval '1 day'
 FROM public.member_sessions WHERE token_hash=repeat('1',64);
INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) SELECT '00000000-0000-4000-a000-0000000000fe',tenant_id,actor_type,actor_id FROM public.member_sessions WHERE token_hash=repeat('1',64);
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at)
 SELECT tenant_id,actor_type,actor_id,repeat('e',64),'ACCESS',credential_version,identity_version,'00000000-0000-4000-a000-0000000000fe',1,now()-interval '2 day',now()-interval '1 day'
 FROM public.member_sessions WHERE token_hash=repeat('1',64);

DO $$ BEGIN
 BEGIN
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1','fixture','MEMBER_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000bb1','OWNER','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
 RAISE EXCEPTION 'foreign recovery issuer accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;

-- Synthetic preseeded proof. These are digest-shaped test values, never issued credentials.
INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1',repeat('b1',32),'MEMBER_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa1','OWNER','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa2',repeat('b6',32),'STAFF_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa1','OWNER','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at) VALUES
 (repeat('9',64),repeat('0',64),'00000000-0000-4000-a000-0000000000ca',1,'LOGIN',now()+interval '1 day'),
 (repeat('8',64),:'selector_digest','00000000-0000-4000-a000-0000000000ca',1,'LOGIN',now()+interval '1 day');
DO $$ BEGIN
 BEGIN
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a2','null-role','MEMBER_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000bb1',NULL,'fixture','PRIVATE',now(),now()+interval '1 day',1,1);
 RAISE EXCEPTION 'missing issuer role accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,delivery_method,issued_at,expires_at)
 VALUES('00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa2','wrong-purpose','OWNER_RESET_LINK',1,gen_random_uuid(),'SERVICE','EMAIL',now(),now()+interval '1 day');
 RAISE EXCEPTION 'cross-purpose proof accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-000000000f10','00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1');
INSERT INTO public.member_sessions(id,tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at,revoked_at)
 VALUES('00000000-0000-4000-a000-0000000000c1','00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1',repeat('a1',32),'ACCESS',1,1,'00000000-0000-4000-a000-000000000f10',1,now()-interval '1 minute',now()+interval '1 day',NULL);
INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,predecessor_id,issued_at,expires_at)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1',repeat('a2',32),'ACCESS',1,1,'00000000-0000-4000-a000-000000000f10',2,'00000000-0000-4000-a000-0000000000c1',now(),now()+interval '1 day');
DO $$ BEGIN
 BEGIN
 INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,predecessor_id,issued_at,expires_at)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1',repeat('a3',32),'ACCESS',1,1,'00000000-0000-4000-a000-000000000f10',3,'00000000-0000-4000-a000-0000000000c1',now(),now()+interval '1 day');
 RAISE EXCEPTION 'generation skip accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;

GRANT SELECT ON public.tenants,public.platform_users,public.gym_users,public.members,public.member_credentials,public.tenant_login_aliases,public.staff_permission_grants,public.member_number_claims,public.discovery_contexts,public.platform_families,public.workforce_families,public.member_families,public.platform_sessions,public.workforce_sessions,public.member_sessions,public.platform_recovery,public.workforce_recovery,public.member_recovery,public.auth_rate_buckets,public.security_events,public.tenant_audit_logs TO app_phase2_custody;

INSERT INTO public.gym_users(id,tenant_id,role,normalized_username,permission_version,status,password_hash,credential_version)
 VALUES('00000000-0000-4000-a000-000000000aa3','00000000-0000-4000-a000-00000000000a','STAFF','pending',1,'PENDING_SETUP','NONAUTHENTICATING_FIXTURE',1),
 ('00000000-0000-4000-a000-000000000aa4','00000000-0000-4000-a000-00000000000a','STAFF','former-grant',1,'ACTIVE','NONAUTHENTICATING_FIXTURE',1);
INSERT INTO public.staff_permission_grants(tenant_id,staff_id,permission_key,owner_id,revoked_at)
 VALUES('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa2','recovery.issue','00000000-0000-4000-a000-000000000aa1',NULL),
 ('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-000000000aa4','recovery.issue','00000000-0000-4000-a000-000000000aa1',now());
INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa2',repeat('b2',32),'STAFF_SETUP',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa1','OWNER','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa3',repeat('b3',32),'STAFF_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa1','OWNER','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','STAFF','00000000-0000-4000-a000-000000000aa3',repeat('b4',32),'STAFF_SETUP',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa1','OWNER','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a1',repeat('c1',32),'MEMBER_RESET_CHALLENGE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa2','STAFF','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000a','MEMBER','00000000-0000-4000-a000-0000000000a2',repeat('c2',32),'MEMBER_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000aa4','STAFF','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES('00000000-0000-4000-a000-00000000000b','MEMBER','00000000-0000-4000-a000-0000000000b1',repeat('c3',32),'MEMBER_RESET_CODE',1,gen_random_uuid(),'WORKFORCE','00000000-0000-4000-a000-000000000bb2','STAFF','fixture','PRIVATE',now(),now()+interval '1 day',1,1);
INSERT INTO public.workforce_families(id,tenant_id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-000000000fd1','00000000-0000-4000-a000-00000000000a','OWNER','00000000-0000-4000-a000-000000000aa1');
 INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,issued_at,expires_at)
 VALUES('00000000-0000-4000-a000-00000000000a','OWNER','00000000-0000-4000-a000-000000000aa1',repeat('d1',32),'ACCESS',1,1,'00000000-0000-4000-a000-000000000fd1',1,now(),now()+interval '1 day');
INSERT INTO public.platform_families(id,actor_type,actor_id) VALUES('00000000-0000-4000-a000-000000000fd2','SUPER_ADMIN','00000000-0000-4000-a000-000000000ad1');
 INSERT INTO public.platform_sessions(actor_type,actor_id,token_hash,purpose,credential_version,mfa_verified_at,family_id,generation,issued_at,expires_at)
 VALUES('SUPER_ADMIN','00000000-0000-4000-a000-000000000ad1',repeat('d2',32),'ACCESS',1,now(),'00000000-0000-4000-a000-000000000fd2',1,now(),now()+interval '1 day');

GRANT SELECT ON public.platform_mfa_challenges,public.platform_totp_use,public.member_recovery_requests,public.workforce_recovery_requests,public.platform_independent_proofs,public.platform_enrollment_pending,public.platform_reset_pending,public.phase2_identity_version TO app_phase2_custody;

GRANT SELECT ON public.platform_audit_logs,public.auth_rate_events,public.assisted_evidence_consumptions,public.owner_recovery_delivery TO app_phase2_custody;
