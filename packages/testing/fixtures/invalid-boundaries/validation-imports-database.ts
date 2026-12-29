// Deliberate failing fixture for T-046: validation importing database
import { createBoundedPool } from '@gym-erp/database';

export const forbiddenValidationImport = createBoundedPool;
