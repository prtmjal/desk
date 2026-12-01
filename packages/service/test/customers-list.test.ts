import { afterEach, describe, expect, it } from "vitest";
import { FakeLlm } from "@desk/extract";
import { aliases, orders, withTenant } from "@desk/db";
import { applyEdit, confirmOrder, getCustomer, ingest, listCustomers, listOrders, type Actor } from "../src/index";
import { createWorld, email, extractedLine, extractedOrder, extraction, type World } from "./harness";

const USER: Actor = { kind: "system" };
let w: World;
afterEach(async () => {
  await w?.pg.close();
});

describe("customers list counts", () => {
  it("shows the same alias and order counts as the customer detail page", async () => {
    w = await createWorld({
      llm: new FakeLlm({ extraction: extraction([extractedOrder({ po: "PO-300", customerName: "Harbor Point Electric", lines: [extractedLine(1, { part: "HP-EMT34", desc: "three quarter emt", qty: 10, uom: "EA", price: 9.8 })] })]) }),
    });
    await ingest(w.deps, w.tenantId, email());
    const [o] = await listOrders(w.deps, w.tenantId);
    const emt = await withTenant(w.deps.db, w.tenantId, async (tx) => (await tx.query.items.findFirst({ where: (i, { eq }) => eq(i.sku, "EMT-075-10") }))!);
    await applyEdit(w.deps, w.tenantId, o!.id, { type: "set_line_item", lineNo: 1, itemId: emt.id }, USER);
    await confirmOrder(w.deps, w.tenantId, o!.id, USER);

    const raw = await withTenant(w.deps.db, w.tenantId, async (tx) => ({ aliases: await tx.select().from(aliases), orders: await tx.select().from(orders) }));
    expect(raw.aliases).toHaveLength(1);
    expect(raw.orders).toHaveLength(1);
    expect(raw.aliases[0]!.customerId).toBe(raw.orders[0]!.customerId);

    const list = await listCustomers(w.deps, w.tenantId);
    const harbor = list.find((c) => c.name.startsWith("Harbor Point"))!;
    const detail = (await getCustomer(w.deps, w.tenantId, harbor.id))!;
    expect(detail.aliases).toHaveLength(1);
    expect(detail.recent).toHaveLength(1);
    expect({ aliasCount: harbor.aliasCount, orderCount: harbor.orderCount }).toEqual({ aliasCount: 1, orderCount: 1 });
  });
});
