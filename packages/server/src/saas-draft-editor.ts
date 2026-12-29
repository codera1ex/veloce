import {parseSaasPlanDraftEdit,type SaasPlanDraftEdit,type SaasPlanDraftEditResult} from '@gym-erp/contracts';
/** Future approved draft editor transaction port must verify current authorized
 * operator, lock plan scope and append required audit within the same transaction.
 * No public or admin route, default implementation or publication capability. */
export interface DraftEditTransactions {
 edit(input:SaasPlanDraftEdit):Promise<SaasPlanDraftEditResult>;
}
export class SaasDraftEditor {
 constructor(private readonly transactions?:DraftEditTransactions){}
 async edit(raw:unknown):Promise<SaasPlanDraftEditResult>{
  if(!this.transactions)throw Error('Draft editor unavailable');
  const input=parseSaasPlanDraftEdit(raw);if(!input)throw Error('Invalid descriptive draft edit');
  return this.transactions.edit(input);
 }
}
