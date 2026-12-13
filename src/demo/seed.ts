/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export const SEED_VERSION = 5;

/** Stable guest link used on the demo hub, posts and printed cards. */
export const DEMO_SLUG = "urban-ember-dubai";
export const DEMO_TABLE_TOKEN = "demo-t3";
export const DEMO_GUEST_PATH = `/r/${DEMO_SLUG}/t/${DEMO_TABLE_TOKEN}`;

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

let n = 0;
const id = (p: string) => `${p}-${(++n).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const iso = (t: number) => new Date(t).toISOString();
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

function localDayStart(now: number) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const MENU: [string, [string, number, string][]][] = [
  ["Starters", [
    ["Loaded Cheese Fries", 8, "loaded-fries"],
    ["Buffalo Wings (6 pcs)", 12, "buffalo-wings"],
    ["Caesar Salad", 11, "caesar-salad"],
  ]],
  ["Grills", [
    ["Ember Ribeye Steak", 42, "ribeye-steak"],
    ["Grilled Chicken Skewers", 16, "chicken-tikka"],
    ["Beef Kofta Skewers", 17, "seekh-kebab"],
  ]],
  ["Burgers", [
    ["Smash Beef Burger", 15, "smash-burger"],
    ["Crispy Chicken Burger", 13, "chicken-burger"],
  ]],
  ["Pasta & Pizza", [
    ["Chicken Alfredo Pasta", 17, "alfredo-pasta"],
    ["Arrabbiata Pasta", 15, "arrabbiata-pasta"],
    ["Margherita Pizza", 16, "margherita-pizza"],
  ]],
  ["Chef's Signatures", [
    ["Butter Chicken", 19, "chicken-karahi"],
    ["Spiced Chicken Rice Bowl", 16, "chicken-biryani"],
    ["Garlic Flatbread", 4, "garlic-naan"],
  ]],
  ["Drinks", [
    ["Mint Mojito", 6, "mint-margarita"],
    ["Mango Smoothie", 7, "mango-lassi"],
    ["Iced Latte", 6, "iced-latte"],
    ["Fresh Lime Soda", 4, "fresh-lime"],
  ]],
  ["Desserts", [
    ["New York Cheesecake", 9, "cheesecake"],
    ["Fudge Brownie & Ice Cream", 8, "fudge-brownie"],
  ]],
];

/** Items under this price count as sides / drinks when generating orders. */
export const SIDE_PRICE = 9;

const NOTES = ["Medium rare please", "No mayo", "Extra cheese", "Less spicy please", "Sauce on the side", "No onions", null, null, null, null, null, null];
const REVIEWS: [number, string | null][] = [
  [5, "Steak was perfect and the service was super fast!"],
  [5, "Loved ordering from the phone. No waiting for the waiter."],
  [4, "Great burgers, fries could be crispier."],
  [5, "Best smash burger in town 👌"],
  [5, null],
  [4, "QR menu with photos made it easy to choose."],
  [5, "Food came hot and quick. Will come again."],
  [3, "A bit crowded on Friday night but food was good."],
  [5, "Called the waiter from the phone and he came in a minute!"],
  [4, null],
];

export function buildSeed(): Record<string, Row[]> {
  n = 0;
  const now = Date.now();
  const t: Record<string, Row[]> = {
    users: [], profiles: [], organizations: [], restaurants: [], owner_restaurants: [], tables: [], categories: [],
    menu_items: [], orders: [], order_items: [], menu_changes: [], service_requests: [], reviews: [],
  };

  const user = (uidStr: string, email: string, name: string, role: string, org: string | null, rest: string | null, ageDays = 30) => {
    t.users.push({ id: uidStr, email, full_name: name, created_at: iso(now - ageDays * DAY) });
    t.profiles.push({ id: uidStr, email, full_name: name, role, organization_id: org, restaurant_id: rest, created_at: iso(now - ageDays * DAY) });
  };

  /* ---------------- Platform */
  user("u-admin", "admin@virobyte.demo", "Virobyte Admin", "super_admin", null, null, 120);

  /* ---------------- Urban Ember (the hero client, 3 branches) */
  const branches = [
    { id: "r-dubai", name: "Urban Ember — Dubai Marina", slug: DEMO_SLUG, address: "Marina Walk, Dubai Marina, Dubai", phone: "+971 4 555 0123", tables: 12, weight: 1 },
    { id: "r-nyc", name: "Urban Ember — SoHo New York", slug: "urban-ember-nyc", address: "120 Spring Street, SoHo, New York", phone: "+1 212 555 0147", tables: 10, weight: 0.75 },
    { id: "r-london", name: "Urban Ember — Shoreditch London", slug: "urban-ember-london", address: "45 Redchurch Street, Shoreditch, London", phone: "+44 20 7946 0321", tables: 8, weight: 0.5 },
  ];
  t.organizations.push({
    id: "org-urban", owner_user_id: "u-owner", business_name: "Urban Ember", owner_phone: "+971 50 123 4567", owner_secondary_phone: null,
    monthly_fee: 149, paid_amount: 99, payment_status: "pending", next_due_date: ymd(now + 5 * DAY), last_paid_at: iso(now - 25 * DAY),
    payment_note: "London branch added this month (+$49)", is_active: true, created_at: iso(now - 90 * DAY),
  });
  user("u-owner", "daniel@urbanember.demo", "Daniel Carter", "owner", "org-urban", "r-dubai", 90);
  user("u-manager", "sophia@urbanember.demo", "Sophia Lee", "branch_manager", "org-urban", "r-dubai", 60);
  user("u-kitchen", "kitchen.dubai@urbanember.demo", "Marco (Kitchen)", "kitchen_staff", "org-urban", "r-dubai", 60);
  user("u-manager-nyc", "emma@urbanember.demo", "Emma Brooks", "branch_manager", "org-urban", "r-nyc", 40);
  user("u-kitchen-nyc", "kitchen.nyc@urbanember.demo", "Luis (Kitchen)", "kitchen_staff", "org-urban", "r-nyc", 40);

  const dayStart = localDayStart(now);

  branches.forEach((b, bi) => {
    t.restaurants.push({
      id: b.id, organization_id: "org-urban", name: b.name, slug: b.slug, logo_url: "/logos/urban-ember.svg", address: b.address, phone: b.phone,
      wifi_name: "UrbanEmber-Guest", wifi_password: "ember2026", is_active: true, created_at: iso(now - (90 - bi * 30) * DAY),
    });
    t.owner_restaurants.push({ user_id: "u-owner", restaurant_id: b.id, created_at: iso(now - 90 * DAY) });

    const tables: Row[] = [];
    for (let i = 1; i <= b.tables; i++) {
      const row = {
        id: `${b.id}-t${i}`, restaurant_id: b.id, label: `Table ${i}`,
        token: bi === 0 ? `demo-t${i}` : `${b.id.slice(2)}-t${i}`,
        is_active: true, is_open: i <= Math.ceil(b.tables * 0.65), created_at: iso(now - 80 * DAY),
      };
      tables.push(row);
      t.tables.push(row);
    }

    const items: Row[] = [];
    MENU.forEach(([cat, list], ci) => {
      const catId = `${b.id}-c${ci}`;
      t.categories.push({ id: catId, restaurant_id: b.id, name: cat, sort_order: ci + 1 });
      list.forEach(([name, price, img], ii) => {
        const row = {
          id: `${b.id}-m${ci}-${ii}`, restaurant_id: b.id, category_id: catId, name, price, photo_url: `/food/${img}.svg`,
          is_available: !(bi === 0 && name === "Arrabbiata Pasta"), created_at: iso(now - 80 * DAY + (ci * 10 + ii) * MIN),
        };
        items.push(row);
        t.menu_items.push(row);
      });
    });
    const orderable = items.filter((i) => i.is_available);
    const mains = orderable.filter((i) => i.price >= SIDE_PRICE);
    const sides = orderable.filter((i) => i.price < SIDE_PRICE);

    const makeOrder = (at: number, status: string) => {
      const lines: Row[] = [];
      const used = new Set<string>();
      const add = (mi: Row, qty: number) => {
        if (used.has(mi.id)) return;
        used.add(mi.id);
        lines.push({ mi, qty });
      };
      for (let k = 0; k < 1 + Math.floor(Math.random() * 2); k++) add(pick(mains), 1);
      for (let k = 0; k < 1 + Math.floor(Math.random() * 3); k++) add(pick(sides), 1 + Math.floor(Math.random() * 3));
      const pay = pick(["cash", "cash", "card", "wallet", "card"]);
      const orderId = id("o");
      let total = 0;
      for (const l of lines) {
        total += l.mi.price * l.qty;
        t.order_items.push({ id: id("oi"), order_id: orderId, menu_item_id: l.mi.id, name_snapshot: l.mi.name, price_snapshot: l.mi.price, quantity: l.qty, note: pick(NOTES) });
      }
      const order = {
        id: orderId, restaurant_id: b.id, table_id: pick(tables).id,
        order_number: "ORD-" + Math.random().toString(36).slice(2, 7).toUpperCase(),
        status, payment_method: pay, payment_status: pay === "cash" ? (status === "completed" ? "paid" : "unpaid") : "demo_paid",
        total, created_at: iso(at),
      };
      t.orders.push(order);
      return order;
    };

    // Previous 6 days (for weekly reports)
    for (let d = 6; d >= 1; d--) {
      const count = Math.round((18 + Math.random() * 10) * b.weight);
      for (let k = 0; k < count; k++) {
        const at = dayStart - d * DAY + (12 + Math.random() * 11) * 60 * MIN;
        makeOrder(at, Math.random() < 0.06 ? pick(["rejected", "cancelled"]) : "completed");
      }
    }
    // Today: spread across the last few hours, newest ones still in the kitchen
    const from = Math.max(dayStart + 30 * MIN, now - 9 * 60 * MIN);
    const todayCount = Math.round(16 * b.weight);
    for (let k = 0; k < todayCount; k++) {
      const at = from + ((now - 12 * MIN - from) * k) / Math.max(1, todayCount);
      makeOrder(Math.min(at, now - 12 * MIN), Math.random() < 0.05 ? "rejected" : "completed");
    }
    if (bi === 0) {
      makeOrder(now - 9 * MIN, "ready");
      makeOrder(now - 6 * MIN, "preparing");
      makeOrder(now - 4 * MIN, "preparing");
      makeOrder(now - 90 * 1000, "new");
    } else {
      makeOrder(now - 5 * MIN, "preparing");
      makeOrder(now - 2 * MIN, "new");
    }

    // Reviews
    REVIEWS.slice(0, bi === 0 ? 10 : 4).forEach(([rating, comment], k) => {
      t.reviews.push({ id: id("rv"), restaurant_id: b.id, table_id: pick(tables).id, order_id: null, rating, comment, created_at: iso(now - (k * 7 + 3) * 60 * MIN) });
    });
  });

  // Live table call + recent manager edits (the owner's "Menu Change Alerts")
  t.service_requests.push({ id: id("sr"), restaurant_id: "r-dubai", table_id: "r-dubai-t4", request_type: "waiter", status: "open", created_at: iso(now - 2 * MIN), resolved_at: null });
  t.service_requests.push({ id: id("sr"), restaurant_id: "r-dubai", table_id: "r-dubai-t2", request_type: "bill", status: "done", created_at: iso(now - 40 * MIN), resolved_at: iso(now - 37 * MIN) });
  t.menu_changes.push(
    { id: id("mc"), restaurant_id: "r-dubai", menu_item_id: "r-dubai-m1-0", changed_by: "u-manager", old_value: { name: "Ember Ribeye Steak", price: 38, is_available: true }, new_value: { name: "Ember Ribeye Steak", price: 42, is_available: true }, created_at: iso(now - 50 * MIN), is_read: false },
    { id: id("mc"), restaurant_id: "r-dubai", menu_item_id: "r-dubai-m3-1", changed_by: "u-manager", old_value: { name: "Arrabbiata Pasta", price: 15, is_available: true }, new_value: { name: "Arrabbiata Pasta", price: 15, is_available: false }, created_at: iso(now - 35 * MIN), is_read: false },
    { id: id("mc"), restaurant_id: "r-nyc", menu_item_id: null, changed_by: "u-manager-nyc", old_value: null, new_value: { action: "created", name: "Fudge Brownie & Ice Cream", price: 8, is_available: true }, created_at: iso(now - 3 * DAY), is_read: true },
  );

  /* ---------------- Other clients (Super Admin portfolio) */
  const others = [
    { key: "brew-bloom", name: "Brew & Bloom Café", owner: "Olivia Bennett", city: "Camden High Street, London", cc: "+44 20 7946", fee: 49, paid: 49, status: "paid", branches: ["Brew & Bloom — Camden"], logo: "brew-bloom" },
    { key: "burger-yard", name: "The Burger Yard", owner: "James Miller", city: "Bedford Avenue, Brooklyn, New York", cc: "+1 718 555", fee: 99, paid: 49, status: "pending", branches: ["The Burger Yard — Brooklyn", "The Burger Yard — Queens"], logo: "burger-yard" },
    { key: "olive-thyme", name: "Olive & Thyme Bistro", owner: "Lucas Martin", city: "Queen Street West, Toronto", cc: "+1 416 555", fee: 49, paid: 0, status: "overdue", branches: ["Olive & Thyme — Queen St"], logo: "olive-thyme" },
    { key: "coastal-bites", name: "Coastal Bites", owner: "Layla Hassan", city: "Al Barsha, Dubai", cc: "+971 4 555", fee: 149, paid: 149, status: "paid", branches: ["Coastal Bites — Al Barsha", "Coastal Bites — JLT"], logo: "coastal-bites" },
  ];
  others.forEach((o, oi) => {
    const orgId = `org-${o.key}`;
    const ownerId = `u-owner-${o.key}`;
    t.organizations.push({
      id: orgId, owner_user_id: ownerId, business_name: o.name, owner_phone: `${o.cc} 0${oi + 1}${oi}${oi}`, owner_secondary_phone: null,
      monthly_fee: o.fee, paid_amount: o.paid, payment_status: o.status, next_due_date: ymd(now + (o.status === "overdue" ? -6 : 10 + oi * 3) * DAY),
      last_paid_at: o.paid ? iso(now - (20 + oi) * DAY) : null, payment_note: o.status === "overdue" ? "Reminder sent by email" : null,
      is_active: true, created_at: iso(now - (60 - oi * 10) * DAY),
    });
    user(ownerId, `owner@${o.key}.demo`, o.owner, "owner", orgId, null, 60 - oi * 10);
    o.branches.forEach((bn, k) => {
      const rid = `r-${o.key}-${k}`;
      t.restaurants.push({ id: rid, organization_id: orgId, name: bn, slug: `${o.key}-${k + 1}`, logo_url: `/logos/${o.logo}.svg`, address: o.city, phone: `${o.cc} 1${k}${oi}${k}`, wifi_name: null, wifi_password: null, is_active: true, created_at: iso(now - (50 - oi * 10 - k) * DAY) });
      t.owner_restaurants.push({ user_id: ownerId, restaurant_id: rid, created_at: iso(now - 50 * DAY) });
      if (k === 0) t.profiles.find((p) => p.id === ownerId)!.restaurant_id = rid;
      for (let i = 1; i <= 6; i++) t.tables.push({ id: `${rid}-t${i}`, restaurant_id: rid, label: `Table ${i}`, token: `${rid}-t${i}`, is_active: true, is_open: false, created_at: iso(now - 40 * DAY) });
    });
  });

  return t;
}
