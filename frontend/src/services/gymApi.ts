import { request } from "./api";

export const qs = (p?: Record<string, any>) => {
  const e = Object.entries(p || {}).filter(
    ([, v]) => v !== undefined && v !== null && v !== "" && v !== "all",
  );
  return e.length
    ? "?" + new URLSearchParams(e.map(([k, v]) => [k, String(v)])).toString()
    : "";
};
const json = (method: string, body?: any): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export interface ListRes<T = any> {
  success: boolean;
  count: number;
  total?: number;
  page?: number;
  pages?: number;
  data: T[];
  [k: string]: any;
}
export interface OneRes<T = any> {
  success: boolean;
  data: T;
  [k: string]: any;
}

/** list/get/create/update/remove for a tenant-scoped REST resource. */
export const resource = (path: string) => ({
  list: (p?: Record<string, any>) => request<ListRes>(`/${path}${qs(p)}`),
  get: (id: string) => request<OneRes>(`/${path}/${id}`),
  create: (body: any) => request<OneRes>(`/${path}`, json("POST", body)),
  update: (id: string, body: any) =>
    request<OneRes>(`/${path}/${id}`, json("PUT", body)),
  remove: (id: string) =>
    request<{ success: boolean; message: string }>(
      `/${path}/${id}`,
      json("DELETE"),
    ),
});

// multipart POST: plain fields plus an optional photo (face / selfie); the server reads the photo from memory
const form = (
  url: string,
  fields: Record<string, any>,
  photo?: Blob | null,
) => {
  const f = new FormData();
  Object.entries(fields || {}).forEach(
    ([k, v]) => v !== undefined && v !== null && f.append(k, String(v)),
  );
  if (photo) f.append("photo", photo, "photo.jpg");
  return request<any>(url, { method: "POST", body: f });
};
const post = (url: string, body?: any) =>
  request<any>(url, json("POST", body ?? {}));
const get = (url: string, p?: Record<string, any>) =>
  request<any>(`${url}${qs(p)}`);

export const gym = {
  members: {
    ...resource("members"),
    portalAccess: (id: string, password?: string) =>
      post(`/members/${id}/portal-access`, password ? { password } : {}),
    revokePortal: (id: string) =>
      request<any>(`/members/${id}/portal-access`, json("DELETE")),
    overview: (id: string) => get(`/members/${id}/overview`),
    search: (q: string) => get("/members/search", { q }),
  },
  plans: resource("membership-plans"),
  memberships: {
    ...resource("memberships"),
    renew: (id: string, b: any) => post(`/memberships/${id}/renew`, b),
    upgrade: (id: string, b: any) => post(`/memberships/${id}/upgrade`, b),
    upgradeQuote: (id: string, planId: string) =>
      get(`/memberships/${id}/upgrade-quote`, { planId }),
    freeze: (id: string, b: any) => post(`/memberships/${id}/freeze`, b),
    unfreeze: (id: string) => post(`/memberships/${id}/unfreeze`),
    cancel: (id: string, b: any) => post(`/memberships/${id}/cancel`, b),
    transfer: (id: string, b: any) => post(`/memberships/${id}/transfer`, b),
  },
  payroll: (p?: any) => get("/payroll", p),
  invoices: {
    ...resource("invoices"),
    pay: (id: string, b: any) => post(`/invoices/${id}/payments`, b),
    refund: (id: string, b: any) => post(`/invoices/${id}/refund`, b),
    cancel: (id: string) => post(`/invoices/${id}/cancel`),
    sendReceipt: (id: string) => post(`/invoices/${id}/send-receipt`),
    decideClaim: (id: string, accept: boolean) =>
      post(`/invoices/${id}/claim`, { accept }),
    // owner's UPI app / bank statement: books members' waiting UPI payments whose UTR + amount are in it
    importStatement: (file: File, password?: string) => {
      const f = new FormData();
      f.append("file", file);
      if (password) f.append("password", password);
      return request<any>("/invoices/claims/statement", {
        method: "POST",
        body: f,
      });
    },
  },
  classes: {
    ...resource("classes"),
    sessions: (p?: any) => get("/classes/sessions", p),
    roster: (p: any) => get("/classes/roster", p),
    book: (b: any) => post("/classes/book", b),
    cancel: (id: string) => post(`/classes/bookings/${id}/cancel`),
    mark: (id: string, status: string) =>
      post(`/classes/bookings/${id}/mark`, { status }),
  },
  pt: {
    list: (p?: any) => get("/pt", p),
    get: (id: string) => get(`/pt/${id}`),
    create: (b: any) => post("/pt", b),
    schedule: (id: string, b: any) => post(`/pt/${id}/sessions`, b),
    session: (id: string, sid: string, b: any) =>
      request<any>(`/pt/${id}/sessions/${sid}`, json("PATCH", b)),
    commission: (p?: any) => get("/pt/commission", p),
  },
  workouts: resource("workout-plans"),
  diets: resource("diet-plans"),
  measurements: resource("measurements"),
  lockers: {
    ...resource("lockers"),
    assign: (id: string, b: any) => post(`/lockers/${id}/assign`, b),
    release: (id: string) => post(`/lockers/${id}/release`),
  },
  products: {
    ...resource("products"),
    sell: (b: any) => post("/products/sell", b),
    stock: (id: string, b: any) => post(`/products/${id}/stock`, b),
    sales: (p?: any) => get("/products/sales", p),
  },
  purchases: {
    list: (p?: any) => get("/purchases", p),
    create: (b: any) => post("/purchases", b),
    receive: (id: string) => post(`/purchases/${id}/receive`),
    cancel: (id: string) => post(`/purchases/${id}/cancel`),
    setBill: (id: string, b: any) =>
      request<any>(`/purchases/${id}/bill`, json("PUT", b)),
  },
  expenses: resource("expenses"),
  coupons: resource("coupons"),
  announcements: {
    ...resource("announcements"),
    active: () => get("/announcements/active"),
  },
  vendors: resource("vendors"),
  equipment: {
    ...resource("equipment"),
    service: (id: string, b: any) => post(`/equipment/${id}/service`, b),
  },
  reports: {
    overview: (p?: any) => get("/reports/overview", p),
    dues: (p?: any) => get("/reports/dues", p),
    renewals: (p?: any) => get("/reports/renewals", p),
    birthdays: (p?: any) => get("/reports/birthdays", p),
    gst: (p?: any) => get("/reports/gst", p),
    insights: (p?: any) => get("/reports/insights", p),
    analytics: (p?: any) => get("/reports/analytics", p),
    transactions: (p?: any) => get("/reports/transactions", p),
    newMembers: (p?: any) => get("/reports/new-members", p),
    detail: (key: string, p?: any) => get(`/reports/detail/${key}`, p),
    customMeta: () => get("/reports/custom/meta"),
    custom: (p?: any) => get("/reports/custom", p),
  },
  paymentLinks: {
    forInvoice: (id: string) => post(`/payment-links/invoice/${id}`),
    sendNow: () => post("/payment-links/send-now"),
  },
  users: { list: (p?: any) => get("/users", p) },
  attendance: {
    kioskFace: (photo: Blob) => form("/attendance/kiosk-face", {}, photo),
    enroll: (kind: "staff" | "member", fields: any, photo?: Blob | null) =>
      form(
        kind === "member"
          ? "/member-attendance/enroll"
          : "/staff-attendance/enroll",
        fields,
        photo,
      ),
    saveProfile: (id: string, b: any) =>
      request<any>(`/staff-attendance/profile/${id}`, json("PUT", b)),
    assignIds: () => post("/attendance/assign-ids"),
    deviceLogs: (p?: any) => get("/attendance-devices/logs", p),
    devices: () => get("/attendance-devices"),
    addDevice: (b: any) => post("/attendance-devices", b),
    removeDevice: (id: string) =>
      request<any>(`/attendance-devices/${id}`, json("DELETE")),
  },
  memberAtt: {
    list: (p?: any) => get("/member-attendance", p),
    notCheckedIn: (date: string) =>
      get("/member-attendance/not-checked-in", { date }),
    checkIn: (memberId: string) =>
      post("/member-attendance/check-in", { memberId }),
    checkOut: (memberId: string) =>
      post("/member-attendance/check-out", { memberId }),
  },
  staffHr: {
    me: () => get("/staff-attendance/me"),
    checkIn: (fields?: any, photo?: Blob | null) =>
      form("/staff-attendance/check-in", fields || {}, photo),
    checkOut: (fields?: any, photo?: Blob | null) =>
      form("/staff-attendance/check-out", fields || {}, photo),
    records: (month: string, group: string) =>
      get("/staff-attendance/records", { month, group }),
    mark: (b: any) => post("/staff-attendance", b),
    leaves: () => get("/staff-leaves"),
    requestLeave: (b: any) => post("/staff-leaves", b),
    decide: (id: string, b: any) =>
      request<any>(`/staff-leaves/${id}/decision`, json("PUT", b)),
    cancelLeave: (id: string, reason?: string) =>
      post(`/staff-leaves/${id}/cancel`, { reason }),
    editLeave: (id: string, b: any) =>
      request<any>(`/staff-leaves/${id}`, json("PUT", b)),
    allowance: () => get("/staff-leaves/allowance"),
    setAllowance: (b: any) =>
      request<any>("/staff-leaves/allowance", json("PUT", b)),
  },
  sweep: () => post("/memberships/sweep"),
  billing: {
    plans: () => get("/billing/plans"),
    subscription: () => get("/billing/subscription"),
    cashfreeOrder: (b: any) => post("/billing/cashfree/create-order", b),
    cashfreeVerify: (b: any) => post("/billing/cashfree/verify", b),
  },
};
