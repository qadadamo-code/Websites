/** Where an invited member lands for their role: editors in the builder, the others on their own page. */
export const memberHome = (id: string, role: string | null | undefined) =>
  role === 'orders' ? `/p/${id}/orders` : role === 'viewer' ? `/p/${id}/view` : role === 'data' ? `/p/${id}/data` : role === 'analyst' ? `/p/${id}/insights` : `/build/${id}`;
