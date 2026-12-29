// Match the authoritative PostgreSQL-compatible 500-code-point description policy.
export const descriptionMaxUnits = 1000;

export function descriptionLengthMessage(value: string): string {
  if (value.includes('\u0000') || /[\uD800-\uDFFF]/u.test(value)) {
    return 'Use valid text in the description.';
  }
  return [...value].length > 500 ? 'Use no more than 500 characters.' : '';
}

type Draft = {
  planId: string;
  displayName: string;
  description: string;
  revision: number;
  editable: boolean;
};

export function ordinaryDraftRetry(
  drafts: readonly Draft[] | undefined,
  operation: string,
  id: string | undefined,
  edit: { description: string; revision: number } | undefined,
  status: number
): Draft[] | undefined {
  if (operation !== 'describe' || status !== 400 || !id || !edit) return undefined;
  const draft = drafts?.find(
    (row) => row.planId === id && row.revision === edit.revision && row.editable
  );
  // Only the editable draft that was just submitted in this mounted workspace.
  // All other errors retain no previous view.
  return draft
    ? [{ ...draft, description: edit.description }]
    : undefined;
}
