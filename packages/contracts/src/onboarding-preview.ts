import {getSyntheticSaasCatalog} from './saas-catalog.js';

/** Non-executable examples for the authorized synthetic onboarding walkthrough.
 * Not an identity, authority, credential, claim, or receipt from a live API. */
export function getSyntheticOnboardingPreview(){
 const catalog=getSyntheticSaasCatalog();
 const plan=catalog.plans[0];
 if(!plan)throw Error('Synthetic catalog fixture unavailable');
 return Object.freeze({
  mode:'synthetic-preview' as const,
  flows:Object.freeze([
   Object.freeze({kind:'SELF_SIGNUP' as const,label:'Owner signup example',tenantState:'NO_PLAN' as const,ownerState:'PENDING_SETUP' as const,subscription:null,activation:'SIMULATED_ONLY' as const}),
   Object.freeze({kind:'ADMIN_INVITE' as const,label:'Owner invitation example',tenantState:'NO_PLAN' as const,ownerState:'PENDING_SETUP' as const,subscription:null,activation:'SIMULATED_ONLY' as const})
  ]),
  illustrativePendingSelection:Object.freeze({
   planVersionId:plan.planVersionId,planVersion:plan.version,state:'PENDING_ACTIVATION' as const,
   startsAt:null,endsAt:null,graceEndsAt:null,trial:'NOT_AUTHORIZED' as const,
   commercialSelectionAllowed:false,operationalAccess:false
  }),
  registrationAllowed:false,activationAllowed:false,selectionAllowed:false,deliveryAllowed:false
 });
}
