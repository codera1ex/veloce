import {
  buildSaasPlanStructureDraft,
  parseSaasPlanDraftEdit,
  type SaasDraftVersion,
  type SaasPlanDraftEdit,
  type SaasPlanDraftEditResult
} from '@gym-erp/contracts';
interface PlanStore {
  edit(ref: string, input: SaasPlanDraftEdit): Promise<SaasPlanDraftEditResult>;
  append(ref: string, v: SaasDraftVersion, key: string, fingerprint: string): Promise<string>;
  catalog<T>(
    ref: string,
    project: (versions: SaasDraftVersion[]) => T
  ): Promise<{
    structure: T;
    drafts: (Omit<SaasPlanDraftEdit, 'expectedRevision'> & { revision: number })[];
    versions: SaasDraftVersion[];
  }>;
}
/** Internal unpublished catalog. No publication or selection port. */
export class PlatformPlans {
  constructor(private readonly store: PlanStore) {}
  async edit(ref: string, value: unknown) {
    const input = parseSaasPlanDraftEdit(value);
    if (!input) throw Error('Invalid descriptive draft edit');
    return this.store.edit(ref, input);
  }
  async append(ref: string, value: SaasDraftVersion, key: string, fingerprint: string) {
    const version = buildSaasPlanStructureDraft([value]).options.find(
      (o) => o.currentDraft
    )?.currentDraft;
    if (!version) throw Error('Expected current draft');
    return {
      id: await this.store.append(ref, version, key, fingerprint),
      publicationAllowed: false as const
    };
  }
  catalog(ref: string) {
    return this.store.catalog(ref, buildSaasPlanStructureDraft);
  }
}
