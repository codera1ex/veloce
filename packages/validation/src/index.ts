import { z } from 'zod';
import {formatKolkataDateOnly,type HealthProbeType,type MonetaryPaiseString} from '@gym-erp/contracts';

export const healthProbeQuerySchema = z.object({
  probe: z.enum(['live', 'ready'])
}).strict();

export function normalizeHealthProbe(input: unknown): HealthProbeType | null {
  const parsed = healthProbeQuerySchema.safeParse(input);
  if (!parsed.success || !parsed.data.probe) {
    return null;
  }
  return parsed.data.probe;
}

const DECIMAL_INTEGER_PATTERN = /^(?:0|-?[1-9][0-9]{0,37})$/;

/**
 * Parses a decimal integer JSON string (FIN wire contract) into bigint paise.
 * Rejects floating-point strings, whitespace, or non-integer values.
 */
export function parsePaiseString(value: string): bigint {
  if (typeof value !== "string" || !DECIMAL_INTEGER_PATTERN.test(value)) {
    throw new RangeError('Invalid paise');
  }
  return BigInt(value);
}

export function formatPaiseString(paise: bigint): MonetaryPaiseString {
  if (typeof paise !== 'bigint' || !DECIMAL_INTEGER_PATTERN.test(String(paise))) throw new RangeError('Invalid aggregate');
  return paise.toString(10) as MonetaryPaiseString;
}

const MAX_AGGREGATE=10n**38n-1n;
function checkedAggregate(value:bigint):bigint{
  if(typeof value!=='bigint'||value>MAX_AGGREGATE||value< -MAX_AGGREGATE)throw new RangeError('Outside aggregate bounds');
  return value;
}
export function addPaise(a: bigint, b: bigint): bigint {
  return checkedAggregate(checkedAggregate(a)+checkedAggregate(b));
}
export function subtractPaise(a: bigint, b: bigint): bigint {
  return checkedAggregate(checkedAggregate(a)-checkedAggregate(b));
}
/** Unsigned human rupee input, exact individual amount; no Number or rounding. */
export function parseRupeeInputToPaise(value:string):bigint{
  if(typeof value!=='string'||!/^(?:0|[1-9][0-9]{0,18})(?:\.[0-9]{1,2})?$/.test(value))throw new RangeError('Invalid rupee amount');
  const [whole,fraction='']=value.split('.');
  return parseIndividualPaise((BigInt(whole!)*100n+BigInt(fraction.padEnd(2,'0'))).toString());
}

export function formatInrFromPaise(paise: bigint): string {
  checkedAggregate(paise);
  const sign = paise < 0n ? '-' : '';
  const abs = paise < 0n ? -paise : paise;
  const rupees = abs / 100n;
  const remPaise = abs % 100n;
  return `${sign}₹${rupees.toString(10)}.${remPaise.toString(10).padStart(2, '0')}`;
}

export function formatKolkataDateIso(date: Date): string {
  return formatKolkataDateOnly(date);
}

export function parseIndividualPaise(value: string): bigint {
  const amount = parsePaiseString(value);
  if (amount > 9223372036854775807n || amount < -9223372036854775807n) throw new RangeError('Outside amount bounds');
  return amount;
}

// Structural validation only; authentication policy is not approved. These have no routes.
// No password normalization, no fallback from Member discovery to another realm, no client tenant.
const credentialInput=z.string().min(1);
const selectorInput=z.string().min(1);
export const memberDiscoverySchema=z.object({gymSelector:selectorInput,purpose:z.enum(['login','recovery'])}).strict();
export const memberLoginSchema=z.object({discoveryContext:credentialInput,whatsappNumber:credentialInput,password:credentialInput}).strict();
export const ownerLoginSchema=z.object({email:z.email(),password:credentialInput}).strict();
export const staffLoginSchema=z.object({gymSelector:selectorInput,username:credentialInput,password:credentialInput}).strict();
export const platformLoginSchema=z.object({email:z.email(),password:credentialInput}).strict();
