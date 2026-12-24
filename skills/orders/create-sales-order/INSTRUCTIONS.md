Use this skill to create a sales order — the record of something being sold to a customer, with
line items. It maps to `POST /api/sales-orders` (scope `orders:write`). The token also needs
`orders:read` (to check for an existing order after a timeout — `orders:write` does not imply it),
`products:read`, `customers:read` (to look up a `customer_id`), and `settings:read`.

## Before you post

1. **Resolve every product.** For each thing being sold, run the **find-product** skill to get a
   real `product_id` (or exact `sku`). A line can reference `product_id` *or* `sku`; a line with
   neither is a free-text/non-product line and still needs a `description` and `amount`.
2. **Decide the status.** Use `order_status: "draft"` while assembling — a draft may have zero
   lines. Any non-draft status **requires at least one line**. If unsure which non-draft status
   this account uses, create it as a draft first.
3. **Have the money right.** `amount` on each line is the **unit price**, not the line total.
   `quantity` × `amount` is the line value; SKU.io computes totals.
4. **Pick the currency.** Every order needs `currency_code` (or `currency_id`) — the API returns
   `422` without one. `GET /api/currencies` (scope `settings:read`) lists the account's enabled
   currencies with their `code` and `is_default`; use the default unless the order is priced in
   another currency. Don't guess a code the account hasn't enabled — that is also a `422`.

## Required fields

- `order_status` — one of `draft`, `reserved`, `open`, `closed` (see above). `closed` also needs
  `fulfilled_at`.
- `order_date` — a date (ISO-8601). The API rejects the request without it; use today's date for
  a new order.
- `currency_code` — ISO code of an enabled account currency, e.g. `"USD"` (see step 4). Pass
  `currency_id` instead if you already hold the id; one of the two is required.
- `sales_order_lines` — required unless the order is a draft. Each line needs:
  - `description` (required, max 255)
  - `quantity` (required, ≥ 0; a `0` line also needs `canceled_quantity`)
  - `amount` (required unit price)
  - `product_id` **or** `sku` to link a catalog product (optional but recommended)
  - `warehouse_id` — optional (required if you set a `warehouse_routing_method` of `warehouse`),
    but worth setting when you know where the stock is. Leave it out and the line takes a default
    warehouse that may hold no stock: the order is still created, and the problem only surfaces at
    fulfilment as "insufficient allocation" against a warehouse nobody chose.

Useful optional header fields: `customer_id`, `store_id`, `sales_channel_id`,
`customer_po_number`, `shipping_method_id`, `shipping_address_id`, `billing_address_id`,
`ship_by_date`, `memo_for_customer`, `sales_rep_name`.

## Request

```bash
curl -sS -X POST "https://$SKU_TENANT.sku.io/api/sales-orders" \
  -H "Authorization: Bearer $SKU_PAT" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{
    "order_status": "open",
    "order_date": "2026-07-09",
    "currency_code": "USD",
    "customer_id": 4821,
    "customer_po_number": "PO-99123",
    "sales_order_lines": [
      { "product_id": 1567, "description": "Blue Widget", "quantity": 10, "amount": 12.50 },
      { "sku": "GADGET-RED-02", "description": "Red Gadget", "quantity": 3, "amount": 29.00 }
    ]
  }'
```

See [`examples/request.json`](./examples/request.json) for the same body as a file.

## Handle the response

- **`201`/`200`** → the created sales order (with its `id`) is returned. Capture the `id`, then
  **output the direct link to the sales order** so the user can click straight into it:

  ```
  https://{tenant}.sku.io/v2/orders/sales-orders/{id}
  ```

  Always end by giving the user this URL along with the SO number and order status — a sales order
  buried in a table search or filter is easy to miss.
- **`422`** → validation failed. The `errors` map names the offending fields with dot-notation
  for lines, e.g. `sales_order_lines.0.quantity`. Fix those specific fields and resubmit — never
  blind-retry the same body. See [`shared/errors.md`](../../../shared/errors.md).
  - A 422 naming **both** `currency_id` and `currency_code`, each "required when the other is not
    present", is **one** problem, not two: you sent neither. Add `currency_code` (step 4).
- **`403`** → the token lacks `orders:write` (or `orders:read` for listing orders, `settings:read`
  for the currency lookup). Mint a token with that scope.

## Guardrails

- Don't invent `customer_id`, `product_id`, `store_id`, or `currency_code` values — resolve them
  first, or omit the optional ones.
- Creating an order is **not idempotent**: a retry after an ambiguous timeout can create a
  duplicate. On timeout, list recent orders with `GET /api/sales-orders/list` (scope `orders:read`)
  — or search by `customer_po_number` — before re-posting.
