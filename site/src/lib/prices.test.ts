import { describe, expect, test } from "bun:test";
import { ignoredFields } from "./catalog";
import { columnValue, discoverColumns } from "./columns";
import { toEntity } from "./model";
import { sellPrice, shopPrice } from "./prices";
import { typeInfo } from "./testing";

describe("sell price", () => {
  test("merchants pay a quarter of the price, rounded down, at least 1", () => {
    expect(sellPrice({ price: 165 })).toBe(41);
    expect(sellPrice({ price: 400 })).toBe(100);
    expect(sellPrice({ price: 25 })).toBe(6);
    expect(sellPrice({ price: 2 })).toBe(1);
  });
  test("an item with no price cannot be sold, and a record without price is not an item", () => {
    expect(sellPrice({ price: 0, sellValue: 1 })).toBe(0);
    expect(sellPrice({ sellValue: 5 })).toBeNull();
  });
  test("a shop row priced 0 charges the item's own price", () => {
    expect(shopPrice({ price: 0 }, { price: 20 })).toBe(20);
    expect(shopPrice({ price: 35 }, { price: 20 })).toBe(35);
    expect(shopPrice({ price: 0 }, undefined)).toBe(0);
  });
  test("items get a 'Sells for' column and leave the unused sellValue blank", () => {
    const potion = toEntity("ConsumableDefinition", { m_Name: "CO_draught", price: 12, sellValue: 5 });
    const columns = discoverColumns("ConsumableDefinition", [potion], typeInfo);
    expect(columns.find((c) => c.id === "@sellPrice")).toMatchObject({ label: "Sells for", kind: "number" });
    expect(columnValue(potion, "@sellPrice")).toBe(3);
    expect(columnValue(potion, "sellValue")).toBeNull();
    expect(ignoredFields("ConsumableDefinition", potion.record).has("sellValue")).toBe(true);
    expect(columns.some((c) => c.id === "sellValue")).toBe(false);
  });
  test("types that are not items get no sell price column", () => {
    const room = toEntity("RoomDefinition", { m_Name: "RM_town", id: "town" });
    expect(discoverColumns("RoomDefinition", [room], typeInfo).some((c) => c.id === "@sellPrice")).toBe(false);
  });
});
