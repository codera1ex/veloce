// Presentation snapshot of the single synthetic gym in phase5-dashboard-sample.spec.ts.
// Export only the fields rendered by each example; this is not an identity or data port.
export const dashboardSample = {
  owner: { members: 2, archivedMembers: 1, activeStaff: 1, activePlans: 2,
    pendingAssignments: 0, pendingReviews: 0 },
  staff: {
    members: [{ id: 'member-a', fullName: 'Sample member A', revision: 1 },
      { id: 'member-b', fullName: 'Sample member B', revision: 1 }],
    activePlans: ['30-day sample', 'Calendar-month sample']
  }
} as const;
