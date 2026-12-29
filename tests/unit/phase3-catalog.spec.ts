import { getSyntheticSaasCatalog } from '@gym-erp/contracts';
import { parsePaiseString, formatPaiseString } from '@gym-erp/validation';
import { bootstrapGymServer } from '@gym-erp/server/gym';

describe('Phase 3 synthetic plan catalog (API-011 preview)', () => {
  test('publishes the deterministic current fixture versions with canonical wire prices and no commercial authority',()=>{
    const catalog=getSyntheticSaasCatalog();
    expect(catalog.mode).toBe('synthetic-preview');
    expect(catalog.revision).toBe('p3-fixture-1');
    expect(catalog.selectionAllowed).toBe(false);
    expect(catalog.activationAllowed).toBe(false);
    expect(catalog.commercialStructureDraft.options).toHaveLength(6);
    expect(catalog.commercialStructureDraft.options.every(option=>option.currentDraft===null)).toBe(true);
    expect(catalog.plans.map(p=>[p.code,p.version])).toEqual([['preview-core',2],['preview-growth',1]]);
    expect(catalog.plans.map(p=>p.planVersionId)).toEqual(['00000000-0000-4000-a003-000000000102','00000000-0000-4000-a003-000000000201']);
    expect(new Set(catalog.plans.map(p=>p.planVersionId)).size).toBe(catalog.plans.length);
    for(const plan of catalog.plans){
      expect(plan.currency).toBe('INR');
      expect(formatPaiseString(parsePaiseString(plan.pricePaise))).toBe(plan.pricePaise);
      expect(plan.entitlements.branchLimit).toBe(1);
      expect(plan.cycle.kind).toBe('illustrative-month');
      expect(Object.isFrozen(plan)).toBe(true);
      expect(Object.isFrozen(plan.entitlements)).toBe(true);
    }
    expect(Object.isFrozen(catalog.plans)).toBe(true);
    expect(getSyntheticSaasCatalog()).toEqual(catalog);
  });

  test('reads the same fixture catalog through the actual opt-in gym API, without a database or Admin portal',async()=>{
    const server=await bootstrapGymServer({port:0,host:'127.0.0.1',syntheticCatalogEnabled:true,
      probePort:{isDatabaseReady:async()=>true,isSchemaCompatible:async()=>true},
      closeResources:async()=>{}});
    try{
      const response=await fetch((await server.app.getUrl())+'/api/v1/onboarding/saas-plans');
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(response.headers.get('cache-control')).toContain('no-store');
      expect(await response.json()).toEqual(getSyntheticSaasCatalog());
    }finally{await server.shutdown();}
  });

  test('preview route is not mounted in the default foundation configuration',async()=>{
    const server=await bootstrapGymServer({port:0,host:'127.0.0.1',
      probePort:{isDatabaseReady:async()=>true,isSchemaCompatible:async()=>true},
      closeResources:async()=>{}});
    try{
      expect((await fetch((await server.app.getUrl())+'/api/v1/onboarding/saas-plans')).status).toBe(404);
    }finally{await server.shutdown();}
  });
});
