# SKU.io Agent Skills

29 skills that teach Claude how to do real operations work in [SKU.io](https://www.sku.io), an
inventory and order management system for e-commerce brands: import a catalog, raise a purchase order,
record a supplier's invoice, count stock, reconcile a supplier statement. You need a SKU.io account.

## Start

Install it in Claude Code:

```
/plugin install sku-skills --marketplace skuio/sku-skills
```

There are two ways to connect, and you can use both:

1. **The SKU.io MCP server** (`https://mcp.sku.io/mcp`) comes with the plugin. Run `/mcp`, choose
   `sku`, and sign in to SKU.io in your browser. You choose there whether Claude can only look things up
   or also make changes, and in which areas.
2. **A Personal Access Token**, for bulk work through the SKU.io API. Ask Claude to "connect to SKU.io"
   and the `connect-to-sku` skill walks you through making one with only the scopes the job needs.

Then describe the job, for example "import these products from this spreadsheet". Claude picks the skill.

## What it runs and sends

- **SKU.io API.** The skills have Claude run `curl` against your own account,
  `https://<your account>.sku.io/api`. The requests carry the token you put in the `SKU_PAT` environment
  variable, with your account name in `SKU_TENANT`. The token goes to your SKU.io account and nowhere else.
- **SKU.io MCP server.** Tool calls go to `https://mcp.sku.io/mcp` after you sign in there with OAuth.
- **Local scripts.** `enrich-channel-content` includes three Node scripts. They read your products and
  save the descriptions you approve through the SKU.io API, using the same token, and one opens a review
  page on your own machine at `localhost`. The plugin has no hooks and starts nothing by itself.
- **Other sites.** `sync-sops` reads SKU.io's public documentation at www.sku.io/docs.
  `enrich-channel-content` may read a manufacturer's website for product facts. `post-to-tiktok` uploads
  large videos to a storage address SKU.io gives it, without your token. `manage-amazon-recovery` works in
  Amazon Seller Central in a browser you have signed in to yourself.
- **Your files.** When you give a skill a spreadsheet, invoice or price list, Claude reads it and sends
  what the job needs to your SKU.io account.

The skills are written instructions, and most tell Claude to show you a change and wait for your yes
before it saves anything. Read what it proposes, above all when it reaches other people, such as emailing a
purchase order to a supplier or publishing a listing. Your token's scopes and your SKU.io role are the hard
limit on what it can do.

## Skills

### Products and listings

- **build-product-catalog**: Import products from a spreadsheet, price list, web page, or pasted text
- **configure-bundles**: Turn bundle and kit listings into products with real components
- **enrich-channel-content**: Amalgamate existing copy into channel-correct descriptions, reviewed before it lands
- **find-matrix-opportunities**: Spot size/colour families hiding in a flat catalog and group them into matrix products
- **find-product**: Resolve a product by SKU, barcode, or fuzzy search
- **map-supplier-costs**: Fill missing supplier costs from price lists or past purchase orders
- **publish-listing**: Draft, validate, and publish a listing to any sales channel
- **update-catalog-pricing**: Apply a supplier's new price file to the existing catalog

### Inventory

- **adjust-inventory**: Increase / decrease / set on-hand stock at a warehouse
- **set-initial-inventory**: Load opening stock per warehouse as an initial count on the inventory start date

### Orders

- **create-sales-order**: Create a sales order with line items

### Purchasing

- **create-purchase-order**: Create a replenishment PO for a supplier from a description or document
- **record-purchase-invoice**: Record a supplier invoice against a PO from the invoice document

### Accounting

- **map-gl-accounts**: Map SKU.io's GL roles onto the customer's QuickBooks or Xero accounts, with sign-off
- **map-product-accounts**: Turn a per-product GL sheet into a few account rules, with sign-off
- **reconcile-supplier-statement**: Match a supplier's statement and bank payments to SKU.io's payables, and fix the gaps
- **record-vendor-credit**: Record a supplier credit memo and apply it to an open bill

### Manufacturing

- **build-boms**: Create BOMs for manufactured products from the user's recipe sheet

### Sales channels

- **manage-amazon-recovery**: Triage, file and follow up on Amazon reimbursement claims
- **optimize-tiktok-listing-quality**: Diagnose and fix POOR/FAIR TikTok Shop listings toward GOOD, reviewed before it lands
- **post-to-tiktok**: Upload a product video, post or schedule it on TikTok, and follow it to published
- **remove-fba-stock**: Return or dispose of FBA stock, many SKUs per order
- **request-integration-authorization**: Send an outside account owner a one-time link to connect an integration, then follow it

### Documents and templates

- **edit-packing-slip-template**: Edit packing-slip templates without breaking the footer banner
- **edit-pdf-template**: Edit, preview, and visually QA any PDF document template — safely

### Setup and automation

- **connect-to-sku**: Authenticate, verify the token and tenant, and establish scopes before anything else
- **create-saved-view**: Create and favorite a saved view — columns, filters, sort — on any data table
- **create-workflow**: Build, validate, publish and test an automation workflow from a node/edge graph
- **sync-sops**: Reconcile your internal SOPs against what changed in SKU.io — automatically

## Help and source

- Guide: <https://www.sku.io/docs/agentic-skills/>
- Source, issues and pull requests: <https://github.com/skuio/sku-skills>
- Privacy policy: <https://www.sku.io/privacy-policy/>

MIT licensed.
