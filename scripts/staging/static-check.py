#!/usr/bin/env python3
"""Ordinary local/configuration-only staging package checks; no deployment/cloud calls."""
import json, os, pathlib, secrets, subprocess, tempfile
root=pathlib.Path(__file__).resolve().parents[2]
stage=root/'scripts/staging'
for p in stage.glob('*.sh'):subprocess.run(['bash','-n',str(p)],check=True)
for p in stage.glob('*.py'):compile(p.read_text(),str(p),'exec')
subprocess.run(['node','--check',str(stage/'archive.mjs')],check=True)
# Fake values exist only in a temporary external file; not credentials or evidence.
example=(root/'infrastructure/staging/staging.env.example').read_text()
names=[line.split('=',1)[0] for line in example.splitlines() if '=' in line and not line.startswith('#')]
assert all(line.endswith('=') for line in example.splitlines() if '=' in line and not line.startswith('#'))
with tempfile.TemporaryDirectory(prefix='exgym-stage-static-') as tmp:
    path=pathlib.Path(tmp);envfile=path/'staging.env';state=path/'state';state.mkdir(mode=0o700);key=path/'offline';key.touch(mode=0o600);key.write_text(secrets.token_hex(32)+'\n')
    envfile.touch(mode=0o600)
    envfile.write_text(''.join(n+'='+('' if n.startswith('PHASE2_MAILBOX_') or n=='PHASE2_OWNER_MAIL_QUEUE_KEY' else secrets.token_hex(24 if n=='PH1_BOOT_PASSWORD' or n.startswith('APP_') else 32))+'\n' for n in names))
    subprocess.run(['python3',str(stage/'check-env.py'),str(envfile),str(root)],check=True)
    env={k:v for k,v in os.environ.items() if k not in names and not k.startswith('COMPOSE_')}
    # Optional local syntax-only mode where Docker CLI unavailable; CI always checks Compose config.
    if os.environ.get('EXGYM_STATIC_NO_DOCKER')!='yes':
        cmd=['docker','compose','--env-file',str(envfile),'--project-directory',str(root/'infrastructure/staging'),'--project-name','exgym-phase2-staging','-f',str(root/'infrastructure/staging/compose.phase2.yml'),'config','--format','json']
        result=subprocess.run(cmd,env=env,check=True,capture_output=True,text=True)
        model=json.loads(result.stdout);services=model['services']
        assert {k for k,v in services.items() if v.get('ports')}=={'caddy'}
        port=services['caddy']['ports'][0];assert port['host_ip']=='127.0.0.1' and str(port['published'])=='8443' and port['target']==443
        assert services['migrate']['environment']['PHASE2_MIGRATIONS_ENABLED']=='true'
        for svc in ['api','admin-api','worker']:
            assert services[svc]['depends_on']['finalize-identity']['condition']=='service_completed_successfully'
        for svc in ['api','admin-api']:
            assert services[svc]['environment']['PHASE2_AUTH_ENABLED']=='true'
        assert services['admin-api']['environment']['DATABASE_URL'].startswith('postgresql://app_platform_admin:')
        assert services['api']['environment']['DATABASE_URL'].startswith('postgresql://app_runtime:')
        for svc in ['marketing-web','admin-web','gym-web','caddy']:
            assert not any(k.startswith('PHASE2_') or k.endswith('_PASSWORD') for k in services[svc].get('environment',{}))
        assert services['api']['environment']['PHASE2_MAILBOX_GATEWAY_URL']==''
        assert model['networks']['internal_net']['internal'] is True
        print('PASS staging Compose model: fixed loopback, role/migration order, identity enabled only in API mains, no web secret injection, mailbox disabled')
    else: print('Compose CLI unavailable locally; CI configuration check required')
    env.update(EXGYM_STAGING_BACKUP_KEY_FILE=str(key),EXGYM_STAGING_STATE_DIR=str(state))
    sample=b'PGDMP'+bytes(range(32))
    sealed=subprocess.run(['node',str(stage/'archive.mjs'),'seal'],input=sample,env=env,check=True,capture_output=True).stdout
    assert sealed!=sample
    restored=subprocess.run(['node',str(stage/'archive.mjs'),'open'],input=sealed,env=env,check=True,capture_output=True).stdout
    assert restored==sample
    print('PASS ordinary encrypted fixture round trip, external env and script syntax (no cloud calls)')
