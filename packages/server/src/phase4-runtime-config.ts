/** Platform commands remain unmounted until reviewed trusted MFA Admin, audit,
 * plan publication/terms, ledger transaction and lifecycle ports exist. */
export function assertPhase4RuntimeDisabled(env:Record<string,string|undefined>){
 const value=env.PHASE4_PLATFORM_ENABLED;
 if(value!==undefined&&value!=='true'&&value!=='false')throw Error('Invalid Phase4 runtime switch');
 if(value==='true')throw Error('Phase4 platform runtime unavailable');
}
