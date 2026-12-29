import {
  createSaasGatewayFixture,
  projectSaasGatewayFixture,
  stageSaasGatewayFixture,
  type SaasGatewayFixtureCycle,
  type SaasGatewayFixtureEvent
} from '@gym-erp/contracts';

type Snapshot = Readonly<{
  cycles: readonly SaasGatewayFixtureCycle[];
  events: readonly SaasGatewayFixtureEvent[];
}>;
export interface SyntheticGatewayRows {
  load(): Promise<Snapshot>;
  append(event: SaasGatewayFixtureEvent): Promise<void>;
}
export interface SyntheticGatewayTransactions {
  run<T>(fn: (rows: SyntheticGatewayRows) => Promise<T>): Promise<T>;
}

// A fixed, separately provisioned fictional subscription. No provider, receipt
// posting, actual authorization, payment, entitlement, invoice or public API.
export class SyntheticSaasGateway {
  constructor(private readonly transactions: SyntheticGatewayTransactions) {}
  async read() {
    return this.transactions.run(async rows => {
      const snapshot = await rows.load();
      return projectSaasGatewayFixture({
        ...createSaasGatewayFixture(snapshot.cycles),
        events: snapshot.events
      });
    });
  }
  async record(event: SaasGatewayFixtureEvent) {
    // Snapshot caller data before awaiting the lock; no mutable request aliases.
    const input = structuredClone(event);
    return this.transactions.run(async rows => {
      const snapshot = await rows.load();
      const before = { ...createSaasGatewayFixture(snapshot.cycles), events: snapshot.events };
      const next = stageSaasGatewayFixture(before, input);
      if (next.events.length > before.events.length)
        await rows.append(next.events[next.events.length - 1]!);
      return projectSaasGatewayFixture(next);
    });
  }
}
