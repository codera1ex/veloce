#!/usr/bin/env python3
"""Validate only the user's separately held staging env. Never echo values."""
import os, pathlib, re, secrets, stat, sys
from urllib.parse import urlparse

DB = ('PH1_BOOT_PASSWORD','APP_MIGRATOR_PASSWORD','APP_ADMIN_PASSWORD','APP_RUNTIME_PASSWORD','APP_WORKER_PASSWORD','APP_BACKUP_PASSWORD','APP_RESTORE_PASSWORD','APP_PLATFORM_ADMIN_PASSWORD')
KEYS = ('PHASE2_WORKFORCE_KEY','PHASE2_MEMBER_KEY','PHASE2_SELECTOR_KEY','PHASE2_PLATFORM_KEY','PHASE2_MFA_KEY')
MAIL=('PHASE2_MAILBOX_GATEWAY_URL','PHASE2_MAILBOX_GATEWAY_BEARER','PHASE2_OWNER_MAIL_QUEUE_KEY')

def fail(message):
    raise ValueError(message)

def validate(path, repo):
    p=pathlib.Path(path)
    if not p.is_absolute() or p.is_symlink(): fail('Env file must be an absolute, non-symlink path')
    p=p.resolve(strict=True); root=pathlib.Path(repo).resolve(strict=True)
    if p.is_relative_to(root): fail('Env file must be outside this checkout')
    if any((parent/'.git').exists() for parent in [p.parent,*p.parent.parents]): fail('Env file must be outside any Git checkout')
    st=p.stat()
    if not stat.S_ISREG(st.st_mode) or stat.S_IMODE(st.st_mode)!=0o600 or st.st_uid!=os.getuid() or st.st_size>32768: fail('Require owner-only regular file mode 0600')
    found={}
    for line in p.read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#'): continue
        k, sep, value=line.partition('=')
        if not sep or k not in DB+KEYS+MAIL or k in found: fail('Unexpected or duplicate variable name')
        if any(c.isspace() for c in value) or any(c in value for c in '$"\'`#\\'): fail('Use literal unquoted values only')
        found[k]=value
    for key in DB+KEYS:
        size=48 if key in DB else 64
        if not re.fullmatch(f'[a-f0-9]{{{size}}}',found.get(key,'')) or set(found[key])=={'0'}: fail('Missing or invalid independently generated '+key)
    values=[found[k] for k in DB+KEYS]
    optional=[found.get(k,'') for k in MAIL]
    if any(optional):
        if not all(optional) or os.environ.get('EXGYM_TEST_MAIL_GATEWAY_APPROVED')!='yes': fail('Explicit test-only gateway approval and complete configuration required')
        url=urlparse(optional[0])
        if url.scheme!='https' or not url.hostname or url.username or url.password or url.query or url.fragment: fail('Gateway endpoint must be approved HTTPS without userinfo/query/fragment')
        if not re.fullmatch(r'[A-Za-z0-9._~-]{24,512}',optional[1]) or not re.fullmatch(r'[a-f0-9]{64}',optional[2]) or set(optional[2])=={'0'}: fail('Invalid gateway bearer or mail queue key format')
        values.append(optional[2])
    if len(set(values))!=len(values): fail('All staging passwords/keys must be separate')
    return bool(any(optional))

def create(path,repo):
    if os.environ.get('EXGYM_DEDICATED_STAGING')!='yes':fail('Dedicated staging confirmation required')
    p=pathlib.Path(path)
    if not p.is_absolute() or p.exists() or p.is_symlink():fail('New absolute file required; no overwrite')
    parent=p.parent.resolve(strict=True);root=pathlib.Path(repo).resolve(strict=True)
    if parent.is_relative_to(root) or any((a/'.git').exists() for a in [parent,*parent.parents]):fail('External directory outside Git required')
    st=parent.stat()
    if stat.S_IMODE(st.st_mode)!=0o700 or st.st_uid!=os.getuid():fail('User-owned mode 0700 directory required')
    fd=os.open(parent/p.name,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    with os.fdopen(fd,'w') as f:
        for k in DB+KEYS:f.write(k+'='+secrets.token_hex(24 if k in DB else 32)+'\n')
        for k in MAIL:f.write(k+'=\n')

if __name__=='__main__':
    try:
        if sys.argv[1]=='--create':create(sys.argv[2],sys.argv[3]);print('Created external staging env; no values printed; mailbox disabled')
        else:
            mail=validate(sys.argv[1],sys.argv[2]); print('External staging env validated; mailbox '+('configured for operator-approved test-only gateway' if mail else 'disabled'))
    except (OSError, ValueError, IndexError) as e:
        print('Staging env validation failed: '+(str(e) if isinstance(e,ValueError) else 'unreadable/missing file'),file=sys.stderr);sys.exit(1)
