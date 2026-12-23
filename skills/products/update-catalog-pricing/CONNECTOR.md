---
description: "Apply a supplier's new price list, or new selling prices, to products already in SKU.io. Matches the rows, shows old and new prices side by side, and saves only what the user approves."
---
Use this skill when new prices arrive for products that are already in SKU.io. It never creates products.

## Cost or selling price?

- **Supplier cost** is what the business pays. A supplier's price file changes this.
- **Selling price** is what it charges. Change it only when the user asks. A cost file alone must not change it.

Neither one changes the value of stock already on hand.

## 1. Read the file

Find the header row and the column that is the user's own cost. Price files often carry list, retail and dealer
columns too. If there's only a gross price and a stated discount, work out the net and say so. Note the effective
date. A blank price, or "USE <other item>", means discontinued. Never save it as zero.

## 2. Match

Find the supplier: `api_read` on `/api/v2/suppliers` with `filter[search]`. Then read the products once, every page:

```json
{ "per_page": 50, "included": ["id", "sku", "name", "mpn", "barcode", "default_supplier_id", "default_supplier_sku", "default_supplier_price"] }
```

on `/api/v2/products`. Always send `included`, or only a few products fit in a reply. For a short file, use
`find_product` per row instead.

Match on SKU, then supplier item number, then `mpn`, then barcode. Exact matches only. `GSS342` and `GSS342G3`
may be a replacement part: ask.

## 3. Show the difference

Read `/api/products/{productId}/suppliers` for the current price and the **name of its price tier**. Show:

- **Updates**: product, old price, new price, percent change. Point out anything over 10%.
- **Unchanged**: a count.
- **Discontinued** and **possible replacements**.
- **In the file but not in SKU.io**: a count and a few examples.
- **From this supplier but not in the file**: they may have been dropped.

Get a yes before saving, with the effective date in the question.

## 4. Save

One `update_product_pricing` call per product:

```json
{ "id": 45, "suppliers": [ { "supplier_id": 1, "operation": "updateOrCreate",
  "pricing": [ { "supplier_pricing_tier_name": "Wholesale", "price": 81.82 } ] } ] }
```

For selling prices, add `"pricing": [ { "product_pricing_tier_name": "Retail", "price": 129.99 } ]`.

Copy tier names exactly; a misspelled one creates a new tier. If a row fails, note it and carry on. SKU.io accepts
up to 300 changes an hour from assistants, so tell the user when a long file will take a while.

## 5. Report

Read two or three products back. Report updated (old and new), unchanged, flagged and failed.

## Rules

- Bundles and kits don't follow their parts' prices. Mention them; restate one only if the user asks, and use
  the supplier's own price for the set when the file has one.
- This can't change `unit_cost` or a supplier's item number. List those for the user to update in SKU.io.
- Running the same file twice is safe: the second run shows everything unchanged.
