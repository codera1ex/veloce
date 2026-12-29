/** Founder-approved Phase 3 fixed-duration policy. Pure arithmetic only; a
 * calculation is not settlement evidence, a subscription grant or authority. */
export const SAAS_FIXED_CYCLE_POLICY=Object.freeze({
 version:'p3-fixed-days-v1' as const,
 timeZone:'Asia/Kolkata' as const,
 dayMs:86400000,
 days:Object.freeze({MONTHLY:30,ANNUAL:365}),
 graceDays:3,
 earlyRenewal:'APPEND_AT_EXPIRY' as const,
 lateRenewal:'START_AT_SETTLEMENT' as const
});
export type SaasCycleOption=keyof typeof SAAS_FIXED_CYCLE_POLICY.days;
const instant=(value:string)=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||value.startsWith('0000'))throw Error('Expected canonical timestamp');
 const ms=Date.parse(value);
 if(!Number.isFinite(ms)||new Date(ms).toISOString()!==value)throw Error('Expected canonical timestamp');
 return ms;
};
const canonicalInstant=(ms:number)=>{const value=new Date(ms).toISOString();instant(value);return value;};
/** Illustrative proposed dates using a supplied settlement instant. The runtime
 * grant/settlement authorization, period persistence and reconciliation are P4+. */
export function calculateSaasCycleExample(input:Readonly<{billingOption:SaasCycleOption;settlementAt:string;previousEndAt:string|null}>) {
 const settlement=instant(input.settlementAt);
 const previous=input.previousEndAt===null?null:instant(input.previousEndAt);
 const duration=SAAS_FIXED_CYCLE_POLICY.days[input.billingOption];
 if(duration===undefined)throw Error('Unknown cycle');
 const start=previous===null?settlement:Math.max(previous,settlement);
 const end=start+duration*SAAS_FIXED_CYCLE_POLICY.dayMs;
 const graceEnd=end+SAAS_FIXED_CYCLE_POLICY.graceDays*SAAS_FIXED_CYCLE_POLICY.dayMs;
 return Object.freeze({policyVersion:SAAS_FIXED_CYCLE_POLICY.version,timeZone:SAAS_FIXED_CYCLE_POLICY.timeZone,
  startsAt:canonicalInstant(start),endsAt:canonicalInstant(end),graceEndsAt:canonicalInstant(graceEnd),
  durationDays:duration,grantAllowed:false as const});
}
