---
description: "Create bills of materials (recipes) in SKU.io for products the business makes, from its recipe or formula sheet. Works out units and batch sizes, gets approval, and saves each as a draft for a person to activate."
---
Use this skill to enter what goes into each product the business makes. Every BOM is saved as a **draft**; a
person activates it in SKU.io.

## 1. Find products with no recipe

- `api_read` on `/api/v2/products` with `filter[type]` = `manufactured`, `per_page` 50 and
  `included` = `["id", "sku", "name", "archived_at"]`. Read every page and skip archived ones.
- `api_read` on `/api/manufacturing/boms` with `per_page` 25, every page. A product is covered when one of its
  BOMs has `component_lines_count` above 0. A BOM with no lines was started by someone: list it, don't add another.

## 2. Read the recipe sheet

Get one row per ingredient: finished SKU, batch size, ingredient, quantity, unit, scrap percent. Ask instead of assuming:

- Are quantities per unit or per batch?
- Should packaging and labels be included?
- Which one, when the sheet offers alternatives?

## 3. Match ingredients and units

Find each with `find_product`. An ingredient must be `standard`, `kit`, `blemished` or `manufactured`. If it isn't in
SKU.io, hold that recipe and offer `build-product-catalog`.

Leave `uom_id` out when the sheet uses the unit the ingredient is stocked in. Otherwise convert it (120 g is 0.12
kg) and show that, or use a unit that is turned on for the ingredient:
`api_read` on `/api/manufacturing/products/{product}/units-of-measure`.

## 4. Get a yes

For each: product, how many a batch makes, ingredients with quantity, unit and scrap, the start date, and where in
the sheet it came from. List what you're holding.

## 5. Save

Check again that the product has no BOM (`api_read` on `/api/manufacturing/boms` with `filter[product_id]`), then
`api_write` to `POST /api/manufacturing/boms` with an `idempotency_key`:

```json
{ "product_id": 900, "name": "Sourdough Loaf 800g, recipe v1", "effective_from": "2026-10-21",
  "version_notes": "Recipes tab, rows 4 to 6; approved by the user",
  "output_lines": [ { "product_id": 900, "role": "primary", "quantity": 12 } ],
  "component_lines": [ { "product_id": 501, "quantity": 6, "expected_scrap_percent": 2 },
                       { "product_id": 502, "quantity": 0.12 } ] }
```

- Don't send `status` or `is_default`. SKU.io refuses them here and makes a draft.
- Leave `output_lines` out when the quantities are for one unit.

Work in groups of 25 or fewer. If one fails, note the message and carry on.

## 6. Report

Read two or three back at `/api/manufacturing/boms/{bom}`. List created, held and failed, and remind the user to review and activate
the drafts.

Never change, activate or replace an existing BOM, and never guess a quantity. A wrong recipe miscosts every batch.
