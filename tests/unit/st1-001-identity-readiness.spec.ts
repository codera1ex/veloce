import {
  expectedIdentityInventory, validateIdentityInventory,
} from '../../packages/database/src/identity-readiness.js';

describe('Identity readiness catalog inventory (ordinary metadata fixtures)',()=>{
  test.each(['PHASE2','PHASE3_WF01','PHASE4'] as const)('complete reviewed %s inventory is accepted',stage=>{
    const report=validateIdentityInventory(stage,expectedIdentityInventory(stage));
    expect(report).toEqual({stage,ok:true,issues:[]});
    expect(Object.isFrozen(report.issues)).toBe(true);
  });

  test('all expected resolver and runtime role entries must exist',()=>{
    const sample=expectedIdentityInventory('PHASE2');
    sample.roles=sample.roles.filter(r=>r.name!=='app_workforce_resolver');
    expect(validateIdentityInventory('PHASE2',sample)).toMatchObject({ok:false,issues:['ROLE_INVENTORY:app_workforce_resolver']});
  });

  test('unexpected login status and retained schema privilege fail closed',()=>{
    const sample=expectedIdentityInventory('PHASE2');
    const resolver=sample.roles.find(r=>r.name==='app_member_resolver')!;
    resolver.login=true;
    resolver.schemaCreate=true;
    expect(validateIdentityInventory('PHASE2',sample)).toMatchObject({ok:false,issues:['ROLE_ATTRIBUTES:app_member_resolver']});
  });

  test.each([
    ['superuser','ROLE_SUPERUSER'],
    ['bypassRls','ROLE_BYPASSRLS'],
    ['createRole','ROLE_CREATEROLE'],
    ['createDb','ROLE_CREATEDB'],
    ['replication','ROLE_REPLICATION'],
  ] as const)('unexpected %s catalog flag fails closed with a specific diagnostic',(flag,category)=>{
    const sample=expectedIdentityInventory('PHASE3_WF01');
    sample.roles.find(r=>r.name==='app_onboarding_svc')![flag]=true;
    expect(validateIdentityInventory('PHASE3_WF01',sample)).toEqual({
      stage:'PHASE3_WF01',ok:false,issues:[category+':app_onboarding_svc'],
    });
  });

  test('table absence, FORCE RLS and ownership checks are mandatory',()=>{
    const sample=expectedIdentityInventory('PHASE2');
    sample.tables=sample.tables.filter(t=>t.name!=='member_sessions');
    const members=sample.tables.find(t=>t.name==='members')!;
    members.force=false;
    members.owner='fixture-role';
    const report=validateIdentityInventory('PHASE2',sample);
    expect(report.ok).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining(['TABLE_INVENTORY:member_sessions','TABLE_OWNERSHIP_OR_RLS:members']));
    expect(JSON.stringify(report)).not.toContain('fixture-role');
  });

  test('required policy presence and reviewed command and role metadata',()=>{
    const sample=expectedIdentityInventory('PHASE2');
    const missing=sample.policies.shift()!;
    const changed=sample.policies[0]!;
    changed.permissive=false;
    changed.roles=['fixture-unexpected-role'];
    const report=validateIdentityInventory('PHASE2',sample);
    expect(report.ok).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining(['POLICY_INVENTORY:'+missing.key,'POLICY_METADATA:'+changed.key]));
    expect(JSON.stringify(report)).not.toContain('fixture-unexpected-role');
  });

  test('reviewed membership presence and unexpected catalog metadata fail closed',()=>{
    const sample=expectedIdentityInventory('PHASE2');
    const missing=sample.memberships.shift()!;
    sample.policies.push({...sample.policies[0]!,key:'fixture-unexpected-policy'});
    const report=validateIdentityInventory('PHASE2',sample);
    expect(report.ok).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining(['MEMBERSHIP_INVENTORY:'+missing.role+'/'+missing.member,'UNEXPECTED_POLICY_METADATA']));
    expect(JSON.stringify(report)).not.toContain('fixture-unexpected-policy');
  });

  test('intended later stage cannot silently fall back to earlier inventory',()=>{
    const p2=expectedIdentityInventory('PHASE2');
    expect(validateIdentityInventory('PHASE3_WF01',p2)).toMatchObject({ok:false,issues:expect.arrayContaining([
      'ROLE_INVENTORY:app_onboarding_writer','ROLE_INVENTORY:app_onboarding_svc','TABLE_INVENTORY:wf01_activations',
    ])});
    expect(validateIdentityInventory('PHASE4',expectedIdentityInventory('PHASE3_WF01'))).toMatchObject({ok:false,issues:expect.arrayContaining([
      'TABLE_INVENTORY:saas_subscription_periods',
    ])});
  });

  test('P2 runtime accepts only recognised forward metadata for preprovisioned WF01',()=>{
    const p2=expectedIdentityInventory('PHASE2'),wf01=expectedIdentityInventory('PHASE3_WF01');
    p2.policies.push(...wf01.policies.filter(p=>!p2.policies.some(prior=>prior.key===p.key)&&p2.tables.some(t=>p.key.startsWith(t.name+'/'))));
    p2.memberships.push(wf01.memberships.find(m=>m.role==='app_onboarding_writer'&&m.member==='app_migrator')!);
    expect(validateIdentityInventory('PHASE2',p2).ok).toBe(true);
    expect(validateIdentityInventory('PHASE3_WF01',p2).ok).toBe(false);
  });

  test('generation and incomplete catalog metadata cannot be considered ready',()=>{
    const sample=expectedIdentityInventory('PHASE2');
    sample.generation=[];
    expect(validateIdentityInventory('PHASE2',sample)).toEqual({stage:'PHASE2',ok:false,issues:['IDENTITY_GENERATION']});
    expect(validateIdentityInventory('PHASE2',null)).toEqual({stage:'PHASE2',ok:false,issues:['CATALOG_SHAPE']});
  });
});
