// What merchants pay for an item. The client never reads ItemDefinition.sellValue; every tooltip, the inventory
// and the shop's sell dialog use ItemDefinition.SellPrice (ItemDefinition.cs), which is derived from price.

/** LootRules.SellRatio and EquipmentSellRatio (both 0.25 in 0.1.56): the share of price a merchant pays. */
export const SELL_RATIO = 0.25;

/** ItemDefinition and its subclasses (EquipmentDefinition, ConsumableDefinition, PetDefinition). */
export const ITEM_TYPES: ReadonlySet<string> = new Set(["ItemDefinition", "EquipmentDefinition", "ConsumableDefinition", "PetDefinition"]);

/** ShopItem.Price: a shop row priced 0 charges the item's own price. */
export function shopPrice(row: Record<string, unknown>, item: Record<string, unknown> | undefined): number {
  const own = typeof row.price === "number" ? row.price : 0;
  if (own > 0) return own;
  return typeof item?.price === "number" ? item.price : 0;
}

/** Gold a merchant pays for one: 0 when it has no price (the merchant won't buy it), null when the record has no price field. */
export function sellPrice(record: Record<string, unknown>): number | null {
  const { price } = record;
  if (typeof price !== "number") return null;
  return price > 0 ? Math.max(1, Math.floor(price * SELL_RATIO)) : 0;
}
