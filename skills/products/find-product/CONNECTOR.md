---
description: "Find a product in SKU.io by SKU, barcode, id or a few words of its name. Use whenever a SKU.io task needs a specific product, or the user asks to look one up."
---
Use this skill to turn "the blue widget" or a scanned barcode into one SKU.io product.

## Pick the lookup

Call `find_product` with **one** of these, the most exact you have:

| You have | Argument |
| --- | --- |
| The product id | `id` |
| The exact SKU | `sku` |
| A barcode (UPC, EAN, GTIN) | `code` |
| Part of a name or SKU | `q` (at least 2 characters; `limit` sets how many come back) |

To find products by selling price or by an attribute such as color, use `search_products`. For stock, follow
up with `get_inventory_levels`.

## Read the result

- **One match:** keep its `id` and `sku`. Other skills use the `id`.
- **Several:** show the closest few with SKU and name and ask which one. Don't take the first.
- **None:** try fewer words once. Then say it wasn't found; it may not exist or may be archived. Never make up an id.

Include the product's `sku_url` when you point the user to it.
