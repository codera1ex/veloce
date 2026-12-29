/** Live mutation/read capabilities remain explicitly unavailable until approved
 * scoped transactional adapters and provider/terms exist. No route is mounted. */
const blocked=['PHASE3_SIGNUP_ENABLED','PHASE3_PLAN_SELECTION_ENABLED','PHASE3_SUBSCRIPTION_READ_ENABLED','PHASE3_ADMIN_INVITATION_ENABLED','PHASE3_DRAFT_EDIT_ENABLED'] as const;
export function assertPhase3RuntimeDisabled(env:Record<string,string|undefined>):void{
 for(const name of blocked){const value=env[name];if(value!==undefined&&value!=='false'&&value!=='true')throw Error('Invalid Phase3 runtime switch');if(value==='true')throw Error('Phase3 runtime capability unavailable; trusted ports not configured');}
}
