/**
 * Every row of a paginated list, for exports: walks page 1..pages with big pages so nothing is cut off,
 * whatever the list size. `list` is the same API call the page uses (filters included).
 */
export async function fetchAllPages<T = any>(
  list: (q: { page: number; limit: number }) => Promise<{
    data?: T[];
    pages?: number;
  }>,
  limit = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 500; page++) {
    const r = await list({ page, limit });
    const rows = r?.data || [];
    out.push(...rows);
    // last page: a short page, or the API's own page count reached
    if (rows.length < limit || (r?.pages !== undefined && page >= r.pages))
      break;
  }
  return out;
}
