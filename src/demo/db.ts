"use client";

/**
 * In-browser stand-in for Supabase. Every visitor gets their own sandbox in
 * localStorage, seeded with a live-looking restaurant. Supports the subset of
 * supabase-js the DineQR UI uses: table queries with embeds, RPCs, realtime
 * channels (synced across tabs), auth and storage.
 */
import { buildSeed, SEED_VERSION } from "./seed";
import { rpc } from "./rpc";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;
export type DB = { tables: Record<string, Row[]>; seededAt: number; version: number };

const DB_KEY = "dineqr-demo:db";
const FILES_KEY = "dineqr-demo:files";
const USER_KEY = "dineqr-demo:user";
const bus = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("dineqr-demo") : null;

let cache: DB | null = null;

export function uid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) {
    try {
      return c.randomUUID();
    } catch {
      /* insecure context (LAN IP) */
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function localDay(ts: number) {
  return new Date(ts).toDateString();
}

export function getDb(): DB {
  if (cache) return cache;
  let parsed: DB | null = null;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) parsed = JSON.parse(raw) as DB;
  } catch {
    parsed = null;
  }
  // Fresh sandbox each local day so "today's sales" always look alive
  if (!parsed || parsed.version !== SEED_VERSION || localDay(parsed.seededAt) !== localDay(Date.now())) {
    parsed = { tables: buildSeed(), seededAt: Date.now(), version: SEED_VERSION };
    cache = parsed;
    persist();
  }
  cache = parsed;
  return cache;
}

function persist() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(cache));
  } catch {
    /* quota: keep working in memory */
  }
}

export function resetDemo() {
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(FILES_KEY);
  cache = null;
  getDb();
  bus?.postMessage({ kind: "reset" });
}

export function table(name: string): Row[] {
  const db = getDb();
  if (!db.tables[name]) db.tables[name] = [];
  return db.tables[name];
}

/* ------------------------------------------------------------ realtime */
type ChangeEvent = { table: string; eventType: "INSERT" | "UPDATE" | "DELETE"; new: Row; old: Row };
type Listener = (e: ChangeEvent) => void;
const listeners = new Set<Listener>();

export function onChange(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(e: ChangeEvent) {
  persist();
  listeners.forEach((l) => l(e));
  bus?.postMessage({ kind: "change", e });
}

if (bus) {
  bus.onmessage = (msg) => {
    cache = null; // another tab wrote: re-read storage
    if (msg.data?.kind === "change") listeners.forEach((l) => l(msg.data.e));
    if (msg.data?.kind === "reset") window.location.reload();
  };
}

/* ------------------------------------------------------------ schema rules */
const DEFAULTS: Record<string, () => Row> = {
  organizations: () => ({ monthly_fee: 0, paid_amount: 0, payment_status: "paid", is_active: true, next_due_date: null, last_paid_at: null, payment_note: null }),
  restaurants: () => ({ is_active: true, logo_url: null, address: null, phone: null, wifi_name: null, wifi_password: null }),
  tables: () => ({ token: Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10), is_active: true, is_open: false }),
  categories: () => ({ sort_order: 0 }),
  menu_items: () => ({ is_available: true, photo_url: null, category_id: null }),
  orders: () => ({ status: "new", payment_status: "unpaid" }),
  menu_changes: () => ({ is_read: false }),
  service_requests: () => ({ status: "open", resolved_at: null }),
};
const UNIQUE: Record<string, string[]> = { restaurants: ["slug"], tables: ["token"], users: ["email"] };
const NO_ID = new Set(["owner_restaurants"]);

/** FK cascades applied on delete (child table, fk column, action). */
const CASCADE: Record<string, [string, string, "delete" | "null"][]> = {
  organizations: [["restaurants", "organization_id", "delete"], ["profiles", "organization_id", "null"]],
  restaurants: [
    ["tables", "restaurant_id", "delete"], ["categories", "restaurant_id", "delete"], ["menu_items", "restaurant_id", "delete"],
    ["orders", "restaurant_id", "delete"], ["service_requests", "restaurant_id", "delete"], ["reviews", "restaurant_id", "delete"],
    ["menu_changes", "restaurant_id", "delete"], ["owner_restaurants", "restaurant_id", "delete"], ["profiles", "restaurant_id", "null"],
  ],
  orders: [["order_items", "order_id", "delete"]],
  tables: [["orders", "table_id", "delete"], ["service_requests", "table_id", "delete"]],
  categories: [["menu_items", "category_id", "null"]],
  menu_items: [["order_items", "menu_item_id", "null"]],
  users: [["profiles", "id", "delete"]],
};

function deleteRows(name: string, pred: (r: Row) => boolean, quiet = false): Row[] {
  const rows = table(name);
  const removed = rows.filter(pred);
  if (!removed.length) return removed;
  getDb().tables[name] = rows.filter((r) => !pred(r));
  for (const r of removed) {
    for (const [child, col, action] of CASCADE[name] || []) {
      if (action === "delete") deleteRows(child, (c) => c[col] === r.id, true);
      else table(child).forEach((c) => c[col] === r.id && (c[col] = null));
    }
    if (!quiet || name === "orders") emit({ table: name, eventType: "DELETE", new: {}, old: r });
  }
  return removed;
}

/* Trigger: log menu edits made by owners / branch managers (log_owner_menu_change) */
function logMenuChange(op: "INSERT" | "UPDATE" | "DELETE", oldRow: Row | null, newRow: Row | null) {
  const user = currentUser();
  const role = table("profiles").find((p) => p.id === user?.id)?.role;
  if (role !== "owner" && role !== "branch_manager") return;
  const pick = (r: Row) => ({ name: r.name, price: r.price, is_available: r.is_available });
  if (op === "UPDATE" && oldRow && newRow) {
    const changed = ["name", "price", "is_available", "category_id"].some((k) => oldRow[k] !== newRow[k]);
    if (!changed) return;
  }
  const row = {
    id: uid(),
    created_at: new Date().toISOString(),
    is_read: false,
    restaurant_id: (newRow || oldRow)!.restaurant_id,
    menu_item_id: op === "DELETE" ? null : newRow!.id,
    changed_by: user?.id ?? null,
    old_value: op === "INSERT" ? null : op === "DELETE" ? { action: "deleted", ...pick(oldRow!) } : pick(oldRow!),
    new_value: op === "DELETE" ? null : op === "INSERT" ? { action: "created", ...pick(newRow!) } : pick(newRow!),
  };
  table("menu_changes").push(row);
  emit({ table: "menu_changes", eventType: "INSERT", new: row, old: {} });
}

/* ------------------------------------------------------------ query builder */
type Result = { data: any; error: { message: string; code?: string } | null; count?: number | null };

const singular = (t: string) => (t.endsWith("ies") ? t.slice(0, -3) + "y" : t.replace(/s$/, ""));

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function project(name: string, rows: Row[], select: string): Row[] {
  const parts = splitTop(select || "*");
  const cols = parts.filter((p) => !p.includes("("));
  const embeds = parts.filter((p) => p.includes("("));
  return rows.map((r) => {
    const base: Row = cols.includes("*") || cols.length === 0 ? { ...r } : Object.fromEntries(cols.map((c) => [c, r[c]]));
    for (const e of embeds) {
      const m = e.match(/^(?:(\w+):)?(\w+)(?:!\w+)?\((.*)\)$/);
      if (!m) continue;
      const [, alias, rel, inner] = m;
      const key = alias || rel;
      const fk = `${singular(rel)}_id`;
      if (fk in r) {
        const target = table(rel).find((x) => x.id === r[fk]);
        base[key] = target ? project(rel, [target], inner)[0] : null;
      } else {
        const back = `${singular(name)}_id`;
        base[key] = project(rel, table(rel).filter((x) => x[back] === r.id), inner);
      }
    }
    return structuredClone(base);
  });
}

const same = (a: unknown, b: unknown) => a === b || (a != null && b != null && String(a) === String(b));
const cmp = (a: any, b: any) => (typeof a === "number" || typeof b === "number" ? Number(a) - Number(b) : String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true }));

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private lim: number | null = null;
  private mode: "many" | "single" | "maybe" = "many";
  private selectStr = "*";
  private returning = false;
  private payload: any = null;
  private upsertConflict: string[] = [];

  constructor(private name: string) {}

  select(cols = "*") {
    if (this.op === "select") this.selectStr = cols;
    else {
      this.returning = true;
      this.selectStr = cols;
    }
    return this;
  }
  insert(v: any) { this.op = "insert"; this.payload = v; return this; }
  upsert(v: any, opts?: { onConflict?: string }) { this.op = "upsert"; this.payload = v; this.upsertConflict = (opts?.onConflict || "id").split(","); return this; }
  update(v: any) { this.op = "update"; this.payload = v; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => same(r[c], v)); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => !same(r[c], v)); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.some((v) => same(r[c], v))); return this; }
  gte(c: string, v: any) { this.filters.push((r) => cmp(r[c], v) >= 0); return this; }
  gt(c: string, v: any) { this.filters.push((r) => cmp(r[c], v) > 0); return this; }
  lte(c: string, v: any) { this.filters.push((r) => cmp(r[c], v) <= 0); return this; }
  lt(c: string, v: any) { this.filters.push((r) => cmp(r[c], v) < 0); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return this; }
  order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending !== false }); return this; }
  limit(n: number) { this.lim = n; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  returns() { return this; }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return new Promise<Result>((res) => setTimeout(() => res(this.run()), 40)).then(ok, bad);
  }

  private match(r: Row) {
    return this.filters.every((f) => f(r));
  }

  private finish(rows: Row[]): Result {
    if (this.mode === "many") return { data: rows, error: null };
    if (rows.length === 1) return { data: rows[0], error: null };
    if (rows.length === 0 && this.mode === "maybe") return { data: null, error: null };
    return { data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" } };
  }

  private run(): Result {
    const name = this.name;
    if (this.op === "select") {
      let rows = table(name).filter((r) => this.match(r));
      for (const o of [...this.orders].reverse()) rows = [...rows].sort((a, b) => (o.asc ? 1 : -1) * cmp(a[o.col], b[o.col]));
      if (this.lim != null) rows = rows.slice(0, this.lim);
      return this.finish(project(name, rows, this.selectStr));
    }
    if (this.op === "insert" || this.op === "upsert") {
      const list: Row[] = Array.isArray(this.payload) ? this.payload : [this.payload];
      const out: Row[] = [];
      for (const input of list) {
        if (this.op === "upsert") {
          const existing = table(name).find((r) => this.upsertConflict.every((k) => same(r[k], input[k])));
          if (existing) {
            Object.assign(existing, input);
            out.push(existing);
            continue;
          }
        }
        const row: Row = { ...(DEFAULTS[name]?.() || {}), ...(NO_ID.has(name) ? {} : { id: uid() }), created_at: new Date().toISOString(), ...input };
        for (const col of UNIQUE[name] || []) {
          if (table(name).some((r) => r[col] === row[col])) {
            return { data: null, error: { message: `duplicate key value violates unique constraint "${name}_${col}_key"`, code: "23505" } };
          }
        }
        table(name).push(row);
        out.push(row);
        emit({ table: name, eventType: "INSERT", new: row, old: {} });
        if (name === "menu_items") logMenuChange("INSERT", null, row);
      }
      return this.returning ? this.finish(project(name, out, this.selectStr)) : { data: null, error: null };
    }
    if (this.op === "update") {
      const out: Row[] = [];
      for (const r of table(name).filter((x) => this.match(x))) {
        const old = { ...r };
        Object.assign(r, this.payload);
        out.push(r);
        emit({ table: name, eventType: "UPDATE", new: r, old });
        if (name === "menu_items") logMenuChange("UPDATE", old, r);
      }
      return this.returning ? this.finish(project(name, out, this.selectStr)) : { data: null, error: null };
    }
    // delete
    const removed = deleteRows(name, (r) => this.match(r));
    if (name === "menu_items") removed.forEach((r) => logMenuChange("DELETE", r, null));
    persist();
    return this.returning ? this.finish(removed) : { data: null, error: null };
  }
}

/* ------------------------------------------------------------ auth */
export type DemoRole = "super_admin" | "owner" | "branch_manager" | "kitchen_staff";

export function currentUser(): { id: string; email: string; user_metadata: { full_name: string } } | null {
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY);
  } catch {
    /* ignore */
  }
  const u = table("users").find((x) => x.id === id);
  return u ? { id: u.id, email: u.email, user_metadata: { full_name: u.full_name } } : null;
}

/** Switch who the visitor is "logged in" as. */
export function actAs(role: DemoRole, restaurantId?: string) {
  const profiles = table("profiles");
  const p =
    profiles.find((x) => x.role === role && (!restaurantId || x.restaurant_id === restaurantId) && x.organization_id === "org-urban") ||
    profiles.find((x) => x.role === role);
  if (!p) return;
  sessionStorage.setItem(USER_KEY, p.id);
  localStorage.setItem(USER_KEY, p.id);
}

export function currentRole(): DemoRole | null {
  const u = currentUser();
  return (table("profiles").find((p) => p.id === u?.id)?.role as DemoRole) ?? null;
}

const authApi = {
  async getUser(): Promise<any> {
    return { data: { user: currentUser() }, error: null };
  },
  async getClaims() {
    const u = currentUser();
    return { data: u ? { claims: { sub: u.id, email: u.email } } : null, error: null };
  },
  async signInWithPassword({ password }: { email: string; password: string }): Promise<any> {
    if (!password) return { data: { user: null }, error: { message: "Password required" } };
    return { data: { user: currentUser() }, error: null };
  },
  async signOut() {
    return { error: null };
  },
  admin: {
    async createUser(input: { email: string; password: string; email_confirm?: boolean; user_metadata?: { full_name?: string } }): Promise<any> {
      const email = input.email.trim().toLowerCase();
      if (table("users").some((u) => u.email === email)) {
        return { data: { user: null }, error: { message: "A user with this email address has already been registered" } };
      }
      const user = { id: uid(), email, full_name: input.user_metadata?.full_name || "", created_at: new Date().toISOString() };
      table("users").push(user);
      persist();
      return { data: { user: { id: user.id, email } }, error: null };
    },
    async updateUserById(id: string, attrs: { email?: string; password?: string; email_confirm?: boolean; user_metadata?: { full_name?: string } }): Promise<any> {
      const u = table("users").find((x) => x.id === id);
      if (!u) return { data: { user: null }, error: { message: "User not found" } };
      if (attrs.email) u.email = attrs.email.toLowerCase();
      if (attrs.user_metadata?.full_name) u.full_name = attrs.user_metadata.full_name;
      persist();
      return { data: { user: { id, email: u.email } }, error: null };
    },
    async deleteUser(id: string): Promise<any> {
      deleteRows("users", (u) => u.id === id, true);
      persist();
      return { data: null, error: null };
    },
  },
};

/* ------------------------------------------------------------ storage */
function readFiles(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(FILES_KEY) || "{}");
  } catch {
    return {};
  }
}

async function shrinkImage(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, 480 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.78);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const storageApi = {
  from(_bucket: string) {
    return {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      async upload(path: string, file: Blob, _opts?: unknown) {
        try {
          const files = readFiles();
          files[path] = await shrinkImage(file);
          localStorage.setItem(FILES_KEY, JSON.stringify(files));
          return { data: { path }, error: null };
        } catch {
          return { data: null, error: { message: "Could not read that image" } };
        }
      },
      getPublicUrl(path: string) {
        return { data: { publicUrl: readFiles()[path] || "" } };
      },
    };
  },
};

/* ------------------------------------------------------------ client */
type ChannelHandler = { table: string; filter?: string; event: string; cb: (p: any) => void };

function makeChannel() {
  const handlers: ChannelHandler[] = [];
  let off: (() => void) | null = null;
  const ch = {
    on(_type: string, cfg: { event: string; schema?: string; table: string; filter?: string }, cb: (p: any) => void) {
      handlers.push({ table: cfg.table, filter: cfg.filter, event: cfg.event, cb });
      return ch;
    },
    subscribe(statusCb?: (s: string) => void) {
      off = onChange((e) => {
        for (const h of handlers) {
          if (h.table !== e.table) continue;
          if (h.event !== "*" && h.event !== e.eventType) continue;
          if (h.filter) {
            const m = h.filter.match(/^(\w+)=eq\.(.+)$/);
            const row = e.eventType === "DELETE" ? e.old : e.new;
            if (m && !same(row[m[1]], m[2])) continue;
          }
          h.cb(e);
        }
      });
      setTimeout(() => statusCb?.("SUBSCRIBED"), 0);
      return ch;
    },
    unsubscribe() {
      off?.();
    },
  };
  return ch;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
type QueryError = { message: string; code?: string } | null;
type QueryResult = { data: any; error: QueryError };
export interface DemoSingle<T> extends PromiseLike<{ data: T | null; error: QueryError }> {
  returns<U = any>(): DemoSingle<U>;
}
export interface DemoQuery extends PromiseLike<{ data: any[] | null; error: QueryError }> {
  select(cols?: string): DemoQuery;
  insert(v: any): DemoQuery;
  upsert(v: any, opts?: { onConflict?: string }): DemoQuery;
  update(v: any): DemoQuery;
  delete(): DemoQuery;
  eq(c: string, v: unknown): DemoQuery;
  neq(c: string, v: unknown): DemoQuery;
  in(c: string, v: readonly unknown[]): DemoQuery;
  gte(c: string, v: unknown): DemoQuery;
  gt(c: string, v: unknown): DemoQuery;
  lte(c: string, v: unknown): DemoQuery;
  lt(c: string, v: unknown): DemoQuery;
  is(c: string, v: unknown): DemoQuery;
  order(c: string, opts?: { ascending?: boolean }): DemoQuery;
  limit(n: number): DemoQuery;
  returns<U = any>(): DemoQuery;
  single<T = any>(): DemoSingle<T>;
  maybeSingle<T = any>(): DemoSingle<T>;
}

export function createDemoClient(..._args: unknown[]) {
  return {
    from: (name: string) => new Query(name) as unknown as DemoQuery,
    rpc: async (fn: string, args: Row): Promise<QueryResult> => {
      await new Promise((r) => setTimeout(r, 120));
      return rpc(fn, args);
    },
    channel: (_name: string) => makeChannel(),
    removeChannel: (ch: { unsubscribe: () => void }) => {
      ch.unsubscribe();
      return Promise.resolve("ok");
    },
    auth: authApi,
    storage: storageApi,
  };
}

export { emit as emitChange };
