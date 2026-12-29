import {memberDiscoverySchema,memberLoginSchema,ownerLoginSchema,staffLoginSchema,platformLoginSchema} from '@gym-erp/validation';
test('synthetic authentication contract rejects scope and realm substitution',()=>{
  expect(memberDiscoverySchema.safeParse({gymSelector:'gym-a',purpose:'login'}).success).toBe(true);
  expect(memberDiscoverySchema.safeParse({gymSelector:'gym-a',purpose:'login',tenantId:'a'}).success).toBe(false);
  expect(memberDiscoverySchema.safeParse({gymSelector:'gym-a',purpose:'admin-login'}).success).toBe(false);
  const input={discoveryContext:'fixture',whatsappNumber:'+9990001',password:'  original  '};
  expect(memberLoginSchema.parse(input).password).toBe('  original  ');
  expect(memberLoginSchema.safeParse({...input,discoveryContext:null}).success).toBe(false);
  expect(memberLoginSchema.safeParse({...input,tenantId:'a'}).success).toBe(false);
  expect(ownerLoginSchema.safeParse(input).success).toBe(false);
  expect(staffLoginSchema.safeParse(input).success).toBe(false);
  expect(platformLoginSchema.safeParse(input).success).toBe(false);
});
