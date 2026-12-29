// Deliberate failing fixture for T-046: gym api importing platform admin entrypoint
import { bootstrapPlatformServer } from '@gym-erp/server/platform';

export const forbiddenCrossRuntimeImport = bootstrapPlatformServer;
