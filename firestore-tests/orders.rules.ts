import { readFileSync } from "node:fs";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

const MAX_ITEMS = 10;
const MAX_AMOUNT = 99;

let env: RulesTestEnvironment;

// Prices alternate between whole numbers and decimals, as on the live menu.
const menuItem = (n: number) => ({
  id: `item-${String(n)}`,
  name: `Dish ${String(n)}`,
  price: n % 2 === 0 ? 10 + n : 9.95 + n,
});

const orderItem = (n: number, changes: Record<string, unknown> = {}) => ({
  ...menuItem(n),
  amount: 1,
  ...changes,
});

const order = (changes: Record<string, unknown> = {}) => ({
  user_id: "alice",
  items: [orderItem(1)],
  created_at: serverTimestamp(),
  status: "pending",
  ...changes,
});

const submit = (data: Record<string, unknown>, uid = "alice") =>
  addDoc(collection(env.authenticatedContext(uid).firestore(), "Orders"), data);

const submitItems = (...items: unknown[]) => submit(order({ items }));

const range = (count: number) => Array.from({ length: count }, (_, n) => n);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-food-delivery",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all(
      range(MAX_ITEMS + 1).map((n) =>
        setDoc(doc(db, "Menu", `item-${String(n)}`), {
          ...menuItem(n),
          description: "Tasty",
          category: "test",
        })
      )
    );
    await setDoc(doc(db, "Orders", "existing"), order());
  });
});

afterAll(async () => {
  await env.cleanup();
});

describe("orders that match the menu", () => {
  test("accepts one item", async () => {
    await assertSucceeds(submit(order()));
  });

  test("accepts the largest order", async () => {
    await assertSucceeds(
      submitItems(...range(MAX_ITEMS).map((n) => orderItem(n, { amount: MAX_AMOUNT })))
    );
  });
});

describe("prices and items", () => {
  test.each([
    ["zero", 0],
    ["negative", -5],
    ["one cent low", menuItem(1).price - 0.01],
    ["higher than the menu", menuItem(1).price + 1],
    ["text", String(menuItem(1).price)],
    ["null", null],
  ])("refuses a price that is %s", async (_, price) => {
    await assertFails(submitItems(orderItem(1, { price })));
  });

  test.each(range(MAX_ITEMS))("refuses a fake price at position %i", async (position) => {
    await assertFails(
      submitItems(...range(MAX_ITEMS).map((n) => orderItem(n, n === position ? { price: 0 } : {})))
    );
  });

  test("refuses another item's price", async () => {
    await assertFails(submitItems(orderItem(1, { price: menuItem(2).price })));
  });

  test("refuses an item that isn't on the menu", async () => {
    await assertFails(submitItems(orderItem(1, { id: "made-up" })));
  });

  test("refuses a changed name", async () => {
    await assertFails(submitItems(orderItem(1, { name: "Dish 2" })));
  });

  test("refuses a missing price", async () => {
    const { id, name, amount } = orderItem(1);
    await assertFails(submitItems({ id, name, amount }));
  });

  test("refuses extra item fields", async () => {
    await assertFails(submitItems(orderItem(1, { discount: 5 })));
  });

  test("refuses an old price after the menu changes", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "Menu", "item-1"), { price: 50 });
    });
    await assertFails(submit(order()));
    await assertSucceeds(submitItems(orderItem(1, { price: 50 })));
  });
});

describe("amounts and order size", () => {
  test.each([
    ["zero", 0],
    ["negative", -1],
    ["a fraction", 0.5],
    ["over the limit", MAX_AMOUNT + 1],
    ["text", "1"],
  ])("refuses an amount that is %s", async (_, amount) => {
    await assertFails(submitItems(orderItem(1, { amount })));
  });

  test("refuses an empty order", async () => {
    await assertFails(submitItems());
  });

  test("refuses more than the most items", async () => {
    await assertFails(submitItems(...range(MAX_ITEMS + 1).map((n) => orderItem(n))));
  });

  test("refuses the same item twice", async () => {
    await assertFails(submitItems(orderItem(1), orderItem(1)));
  });

  test("refuses the same item at both ends of the largest order", async () => {
    await assertFails(
      submitItems(...range(MAX_ITEMS - 1).map((n) => orderItem(n)), orderItem(0))
    );
  });

  test("refuses the same item under another spelling of its id", async () => {
    await assertFails(submitItems(orderItem(1), orderItem(1, { id: "item-1/" })));
    await assertFails(submitItems(orderItem(1), orderItem(1, { id: "/item-1" })));
  });

  test("refuses items that aren't a list", async () => {
    await assertFails(submit(order({ items: { 0: orderItem(1) } })));
  });
});

describe("the rest of the order", () => {
  test("refuses a client's own total", async () => {
    await assertFails(submit(order({ total: 0 })));
  });

  test("refuses any status but pending", async () => {
    await assertFails(submit(order({ status: "delivered" })));
  });

  test("refuses a made-up date", async () => {
    await assertFails(submit(order({ created_at: Timestamp.fromMillis(0) })));
  });

  test("refuses an order for someone else", async () => {
    await assertFails(submit(order(), "mallory"));
  });

  test("refuses a signed-out visitor", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(addDoc(collection(db, "Orders"), order()));
  });
});

describe("existing orders and the menu", () => {
  test("lets only the owner read an order", async () => {
    const read = (uid: string) =>
      getDoc(doc(env.authenticatedContext(uid).firestore(), "Orders", "existing"));
    expect((await assertSucceeds(read("alice"))).exists()).toBe(true);
    await assertFails(read("mallory"));
  });

  test("refuses changing or deleting an order", async () => {
    const existing = doc(env.authenticatedContext("alice").firestore(), "Orders", "existing");
    await assertFails(updateDoc(existing, { items: [] }));
    await assertFails(deleteDoc(existing));
  });

  test("refuses changing a menu price", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(updateDoc(doc(db, "Menu", "item-1"), { price: 0 }));
  });
});
