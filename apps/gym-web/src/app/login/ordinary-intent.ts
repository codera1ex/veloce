// Mounted workspace only: no durable persistence or automatic replay.
type Entry = { request: string; uncertain: boolean };
export class OrdinaryIntents {
  private readonly entries = new Map<string, Entry>();
  private readonly limit = 32;
  begin(key: string, makeId: () => string): string | undefined {
    const existing = this.entries.get(key);
    if (existing) return existing.request;
    if (this.entries.size >= this.limit) return undefined;
    const request = makeId();
    this.entries.set(key, { request, uncertain: false });
    return request;
  }
  acknowledge(key: string): void { this.entries.delete(key); }
  reject(key: string, status?: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    if (!entry.uncertain && status && ['400', '409', '429'].includes(status)) {
      this.entries.delete(key);
    } else entry.uncertain = true;
  }
  clear(): void { this.entries.clear(); }
  get unresolved(): number { return this.entries.size; }
}
export function activeMembershipCount(
  available: boolean,
  members: { terms: { status: string }[] }[]
): number | null {
  return available ? members.filter((m) => m.terms.some((term) => term.status === 'ACTIVE')).length : null;
}
