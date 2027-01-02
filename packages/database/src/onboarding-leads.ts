import type { Pool } from 'pg';
import { authorized } from './platform-store.js';

export type OnboardingLeadStatus = 'pending_verification' | 'provisioned' | 'rejected';

export interface OnboardingLeadRecord {
  id: string;
  leadId: string;
  gymName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string | null;
  city: string;
  message: string | null;
  gymCodeSuggestion: string | null;
  domainSuggestion: string | null;
  status: OnboardingLeadStatus;
  provisionedTenantId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadIngestInput {
  leadId: string;
  gymName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string | null;
  city: string;
  message?: string | null;
  gymCodeSuggestion?: string | null;
  domainSuggestion?: string | null;
}

export interface LeadIngestReceipt {
  id: string;
  leadId: string;
  status: OnboardingLeadStatus;
  duplicate: boolean;
}

export interface ProvisionLeadResult {
  alreadyProvisioned: boolean;
  tenantId: string;
  ownerId: string | null;
  gymCode: string;
  domain: string | null;
}

interface LeadRow {
  id: string;
  lead_id: string;
  gym_name: string;
  owner_name: string;
  owner_phone: string;
  owner_email: string | null;
  city: string;
  message: string | null;
  gym_code_suggestion: string | null;
  domain_suggestion: string | null;
  status: OnboardingLeadStatus;
  provisioned_tenant_id: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapLead(row: LeadRow): OnboardingLeadRecord {
  return {
    id: row.id,
    leadId: row.lead_id,
    gymName: row.gym_name,
    ownerName: row.owner_name,
    ownerPhone: row.owner_phone,
    ownerEmail: row.owner_email,
    city: row.city,
    message: row.message,
    gymCodeSuggestion: row.gym_code_suggestion,
    domainSuggestion: row.domain_suggestion,
    status: row.status,
    provisionedTenantId: row.provisioned_tenant_id,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

export function createLeadIngestStore(pool: Pool) {
  return {
    async ingestLead(input: LeadIngestInput): Promise<LeadIngestReceipt> {
      const inserted = await pool.query<{
        id: string;
        lead_id: string;
        status: OnboardingLeadStatus;
      }>(
        `INSERT INTO public.onboarding_leads (
           lead_id, gym_name, owner_name, owner_phone, owner_email,
           city, message, gym_code_suggestion, domain_suggestion
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (lead_id) DO NOTHING
         RETURNING id, lead_id, status`,
        [
          input.leadId,
          input.gymName,
          input.ownerName,
          input.ownerPhone,
          input.ownerEmail ?? null,
          input.city,
          input.message ?? null,
          input.gymCodeSuggestion ?? null,
          input.domainSuggestion ?? null
        ]
      );

      if (inserted.rows[0]) {
        return {
          id: inserted.rows[0].id,
          leadId: inserted.rows[0].lead_id,
          status: inserted.rows[0].status,
          duplicate: false
        };
      }

      const existing = await pool.query<{
        id: string;
        lead_id: string;
        status: OnboardingLeadStatus;
      }>(
        `SELECT id, lead_id, status FROM public.onboarding_leads WHERE lead_id = $1`,
        [input.leadId]
      );
      const row = existing.rows[0];
      if (!row) throw new Error('Lead ingest unavailable');
      return {
        id: row.id,
        leadId: row.lead_id,
        status: row.status,
        duplicate: true
      };
    }
  };
}

export function createPlatformLeadStore(pool: Pool, accessDigest: string) {
  return {
    async listLeads(status?: OnboardingLeadStatus): Promise<OnboardingLeadRecord[]> {
      return authorized(
        pool,
        accessDigest,
        async (client) => {
          const res = status
            ? await client.query<LeadRow>(
                `SELECT * FROM public.onboarding_leads WHERE status = $1 ORDER BY created_at DESC LIMIT 100`,
                [status]
              )
            : await client.query<LeadRow>(
                `SELECT * FROM public.onboarding_leads ORDER BY created_at DESC LIMIT 100`
              );
          return res.rows.map(mapLead);
        },
        'app_platform_admin'
      );
    },

    async provisionLead(input: {
      leadId: string;
      gymCode: string;
      domain: string | null;
      ownerEmail: string;
      tokenDigest: string;
    }): Promise<ProvisionLeadResult> {
      return authorized(
        pool,
        accessDigest,
        async (client) => {
          const res = await client.query<{
            already_provisioned: boolean;
            tenant_id: string;
            owner_id: string | null;
            gym_code: string;
            domain: string | null;
          }>(
            `SELECT * FROM public.phase4_provision_lead_tenant($1, $2, $3, $4, $5)`,
            [input.leadId, input.gymCode, input.domain, input.ownerEmail, input.tokenDigest]
          );
          const row = res.rows[0];
          if (!row) throw new Error('Lead provisioning unavailable');
          return {
            alreadyProvisioned: row.already_provisioned,
            tenantId: row.tenant_id,
            ownerId: row.owner_id,
            gymCode: row.gym_code,
            domain: row.domain
          };
        },
        'app_platform_admin'
      );
    }
  };
}
