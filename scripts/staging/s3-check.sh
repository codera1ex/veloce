#!/usr/bin/env bash
# Sourced helpers only. User-run AWS commands; no cloud configuration mutation.
S3_REGION=ap-south-1
S3_PREFIX=exgym/phase2-staging/
require_s3(){
 require_command aws
 : "${EXGYM_STAGING_S3_BUCKET:?Set user-owned private bucket name}"
 : "${EXGYM_STAGING_S3_OWNER_ACCOUNT:?Set expected own 12-digit account ID}"
 [[ "$EXGYM_STAGING_S3_BUCKET" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ && "$EXGYM_STAGING_S3_OWNER_ACCOUNT" =~ ^[0-9]{12}$ ]] || fail 'Invalid scoped S3 choices.'
 export AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true AWS_PAGER=''
 unset AWS_ENDPOINT_URL AWS_ENDPOINT_URL_S3 || true
 s3(){ aws --region "$S3_REGION" --no-cli-pager s3api "$@" --bucket "$EXGYM_STAGING_S3_BUCKET" --expected-bucket-owner "$EXGYM_STAGING_S3_OWNER_ACCOUNT"; }
 s3 get-bucket-location --output json | python3 -c 'import sys,json; assert json.load(sys.stdin)["LocationConstraint"]=="ap-south-1"'
 s3 get-public-access-block --output json | python3 -c 'import sys,json; x=json.load(sys.stdin)["PublicAccessBlockConfiguration"]; assert all(x.get(k) is True for k in ("BlockPublicAcls","IgnorePublicAcls","BlockPublicPolicy","RestrictPublicBuckets"))'
 s3 get-bucket-versioning --output json | python3 -c 'import sys,json; assert json.load(sys.stdin)["Status"]=="Enabled"'
 s3 get-bucket-lifecycle-configuration --output json | python3 -c 'import sys,json; rules=json.load(sys.stdin)["Rules"]; assert any(r.get("Status")=="Enabled" and (r.get("Prefix")=="exgym/phase2-staging/" or r.get("Filter")=={"Prefix":"exgym/phase2-staging/"}) and r.get("Expiration",{}).get("Days")==30 and r.get("NoncurrentVersionExpiration",{}).get("NoncurrentDays")==30 for r in rules)'
 receipt 'S3 read-only checks passed: Mumbai, bucket owner, BPA, versioning, scoped current/noncurrent 30-day retention. No configuration modified.'
}
