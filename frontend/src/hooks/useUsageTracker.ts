// Sends page views and crashes to the product backend (/api/telemetry) so the Pixelate Nest CRM dashboard can show
// live usage. Must be called once inside <BrowserRouter> and <AuthProvider>. Never throws, never blocks the UI.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

type Ev = {
  type: "page" | "crash" | "error" | "click" | "leave" | "resume";
  path: string;
  label?: string;
  source?: string;
  at?: number;
  userId?: string;
  role?: string;
  message?: string;
  stack?: string;
};

const queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let identity: { userId?: string; role?: string } = {};
let hooked = false;

function flush() {
  timer = undefined;
  if (!queue.length) return;
  // `ago` instead of a clock time, because device clocks are often wrong. Identity is filled in here too: the first
  // screen after a reload is recorded before the signed-in user has loaded.
  const events = queue.splice(0, 20).map(({ at, ...e }) => ({
    platform: "web",
    ...e,
    userId: e.userId ?? identity.userId,
    role: e.role ?? identity.role,
    ago: Date.now() - (at ?? Date.now()),
  }));
  try {
    fetch(`${import.meta.env.VITE_API_URL}/telemetry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
  if (queue.length) timer = setTimeout(flush, 2000);
}
function push(e: Ev) {
  if (queue.length > 100) return;
  queue.push({ ...identity, ...e, at: Date.now() });
  timer ??= setTimeout(flush, 8000);
}
function flushAll() {
  clearTimeout(timer);
  while (queue.length) flush();
  clearTimeout(timer);
  timer = undefined;
}

// How this browser first reached us (utm tags, else the referring site), remembered for later visits.
function firstSource(): string | undefined {
  try {
    const known = localStorage.getItem("nh_src");
    if (known) return known;
    const q = new URLSearchParams(location.search);
    const utm = ["utm_source", "utm_medium", "utm_campaign"].map((k) => q.get(k)).filter(Boolean).join(" / ");
    const ref = document.referrer ? new URL(document.referrer).hostname : "";
    const src = (utm || (ref !== location.hostname ? ref : "")).slice(0, 100);
    if (src) localStorage.setItem("nh_src", src);
    return src || undefined;
  } catch {
    return undefined;
  }
}

// Only the control's own short name. Never what is typed, and digits are masked (amounts, phone numbers, ids).
function onClick(ev: MouseEvent) {
  const el = (ev.target as Element | null)?.closest?.("button, a, [role=button], [role=tab], [role=menuitem]");
  if (!el) return;
  const label = (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "")
    .replace(/\s+/g, " ").trim().replace(/\d+/g, "#");
  // Long text is a card or a record, not a button name.
  if (label && label.length <= 40) push({ type: "click", path: location.pathname, label });
}

export function useUsageTracker() {
  const { pathname } = useLocation();
  const { user } = useAuth() as { user: any };
  identity = { userId: user?._id ?? user?.id, role: user?.role };

  useEffect(() => {
    if (hooked) return;
    hooked = true;
    window.addEventListener("error", (ev) =>
      push({
        type: "crash",
        path: location.pathname,
        message: ev.message,
        stack: ev.error?.stack,
      }),
    );
    window.addEventListener("unhandledrejection", (ev) =>
      push({
        type: "error",
        path: location.pathname,
        message: String(ev.reason?.message ?? ev.reason),
        stack: ev.reason?.stack,
      }),
    );
    document.addEventListener("click", onClick, true);
    // Leaving the tab stops the clock on this screen; coming back restarts it.
    document.addEventListener("visibilitychange", () => {
      push({ type: document.hidden ? "leave" : "resume", path: location.pathname });
      if (document.hidden) flushAll();
    });
    window.addEventListener("pagehide", flushAll);
  }, []);

  useEffect(() => {
    push({ type: "page", path: pathname, source: firstSource() });
  }, [pathname]);
}
