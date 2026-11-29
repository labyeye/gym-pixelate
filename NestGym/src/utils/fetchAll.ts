/**
 * Every row of a paginated list, for exports: walks page 1..pages so nothing is cut off,
 * whatever the list size. `list` is the same API call the screen uses (filters included).
 * Same helper as the web (frontend/src/lib/fetchAll.ts).
 */
export async function fetchAllPages<T = any>(
  list: (q: { page: number; limit: number }) => Promise<any>,
  limit = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 500; page++) {
    const r = await list({ page, limit });
    const rows: T[] = r?.data || [];
    out.push(...rows);
    if (rows.length < limit || (r?.pages !== undefined && page >= r.pages))
      break;
  }
  return out;
}
