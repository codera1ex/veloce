// Deliberate failing fixture for T-046: mobile app deep-importing server internals
import { HealthController } from '../../../server/src/health.js';

export const forbiddenMobileImport = HealthController;
