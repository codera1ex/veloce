/** Platform business command shapes, not authority. Never accept verified actor identity from clients. */
export type OfflineReceiptIntent=Readonly<{requestKey:string;fingerprint:string;tenantId:string;subscriptionId:string;planVersionId:string;targetCycle:string;receiptRef:string;amountPaise:string}>;
export type ManualPeriodIntent=Readonly<{effectKey:string;fingerprint:string;tenantId:string;subscriptionId:string;planVersionId:string;targetCycle:string;source:'MANUAL_PILOT'|'OFFLINE_RECEIPT';paymentId:string|null}>;
export type DeletionRequestIntent=Readonly<{requestKey:string;fingerprint:string;tenantId:string}>;
export function validPositivePaise(value:unknown):value is string{return typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;}
