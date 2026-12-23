# SKU.io Operations

16 skills for everyday operations work in [SKU.io](https://www.sku.io), an inventory and order management
system for e-commerce brands: import products, raise a purchase order, record a supplier's invoice, correct
stock. You need a SKU.io account.

## Start

1. Install the plugin and connect the SKU.io server that comes with it. In Claude Code, run `/mcp` and choose `sku`.
2. Sign in to SKU.io in your browser. Choose the account, and whether Claude can only look things up or also make
   changes, area by area.
3. Describe the job, for example "enter this supplier invoice". Claude picks the skill.

## What it connects to

- **The SKU.io MCP server**, `https://mcp.sku.io/mcp`, after you sign in there. All reading and changing of your
  SKU.io data goes through it. The plugin never asks for a password or an API token.
- **SKU.io's public documentation**, at <https://www.sku.io/docs/>. The `sync-sops` skill reads it.

When you give a skill a spreadsheet, invoice or price list, Claude reads it and sends what the job needs to your
SKU.io account. The plugin is written instructions only: it has no scripts, no hooks, and starts nothing by itself.

## Before anything changes

The skills tell Claude to show you a change and wait for your yes. SKU.io sets the firm limits: the areas you turned
on when you connected, your role in SKU.io, and its own list of changes assistants may make. Assistants can't
delete, void or cancel records. New sales orders, purchase orders, vendor credits and bills of materials are saved
as drafts. One skill can email someone: `create-purchase-order` sends an order to your supplier, only when you ask.

## Skills

### Products and listings

- **build-product-catalog**: Import products into SKU.io from a spreadsheet, supplier price list, PDF, web page or pasted text.
- **configure-bundles**: Give bundles and kits in SKU.io their components, from the user's kit list or from listing titles, with every recipe approved first.
- **find-product**: Find a product in SKU.io by SKU, barcode, id or a few words of its name.
- **map-supplier-costs**: Fill in missing supplier costs in SKU.io from price lists, quotes or past purchase orders.
- **update-catalog-pricing**: Apply a supplier's new price list, or new selling prices, to products already in SKU.io.

### Inventory

- **adjust-inventory**: Change how much of a product SKU.io says is on hand at a warehouse: add found stock, write off damage or loss, or set it to a counted number.

### Orders

- **create-sales-order**: Create a draft sales order in SKU.io from a description, a customer's email or a purchase order they sent.

### Purchasing

- **create-purchase-order**: Create a draft purchase order in SKU.io from a description, a supplier's order form or a reorder list, and send it to the supplier only when the user says so.
- **record-purchase-invoice**: Record a supplier's invoice (bill) in SKU.io against its purchase order, line by line, and flag price or quantity differences.

### Accounting

- **map-gl-accounts**: Match SKU.io's accounting roles (sales, cost of goods sold, inventory, payables, sales tax) to the business's own QuickBooks or Xero accounts, with the bookkeeper's approval before anything is saved.
- **map-product-accounts**: Turn a spreadsheet of products and their ledger accounts into a few SKU.io account rules, such as every product in one category posting to one sales account, with the bookkeeper's approval.
- **record-vendor-credit**: Record a supplier's credit memo in SKU.io as a draft vendor credit, checked against the document and against earlier credits.

### Manufacturing

- **build-boms**: Create bills of materials (recipes) in SKU.io for products the business makes, from its recipe or formula sheet.

### Setup and automation

- **connect-to-sku**: Connect Claude to a SKU.io account and check what it may do.
- **create-saved-view**: Create a saved view on a SKU.io table: columns, filters and sort under a name, pinned to the user's favorites.
- **sync-sops**: Keep a team's written procedures (SOPs) in step with SKU.io.

## Help

- Guide: <https://www.sku.io/ai-agents/>
- Source and issues: <https://github.com/skuio/sku-skills>
- Privacy policy: <https://www.sku.io/privacy-policy/>

The source repository also has skills for jobs the server doesn't cover yet, such as publishing listings and full
stock counts. Those use the SKU.io API directly and aren't part of this plugin.

MIT licensed.
