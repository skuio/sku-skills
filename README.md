# sku-skills

**Open-source e-commerce agent skills for the [SKU.io](https://developer.sku.io) API — authored
once, generated for Claude, OpenAI, and Gemini.**

A *skill* here is a curated shortcut for an AI agent: for a real business task ("find a product",
"create a sales order", "adjust inventory"), it says *exactly* which SKU.io endpoints to call, in
what order, with which fields — plus the practical e-commerce context an agent needs to get it
right. Instead of rediscovering 4,000+ endpoints every time, an agent loads the skill and acts.

Skills are written **once** in a small, model-agnostic format and compiled into each platform's
native shape:

| Platform | What you get | Where |
| --- | --- | --- |
| **Claude** | An [Agent Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills) folder (`SKILL.md`) | `dist/claude/…` |
| **OpenAI** | GPT/Assistant instructions + an importable Action (OpenAPI) + function-calling `tools.json` | `dist/openai/…` |
| **Gemini** | Gem system instructions + `function_declarations.json` | `dist/gemini/…` |
| **SKU.io MCP server** | The hand-picked tools and skill prompts the hosted SKU.io MCP server serves, from each skill's `mcp:` block | `dist/mcp/manifest.json` |

> **Community-owned & self-evolving.** These are meant to be used, forked, and improved. If a
> skill is wrong or missing, open a PR — your agent can too. See
> [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`AGENTS.md`](./AGENTS.md).

---

## The idea

```
                 skills/orders/create-sales-order/
                 ├── skill.yaml        ← metadata: domain, endpoints, scopes
                 ├── INSTRUCTIONS.md   ← the model-agnostic how-to + e-commerce context
                 └── examples/
                          │
                          │   npm run build
                          ▼
        ┌─────────────────┼──────────────────┐
        ▼                 ▼                  ▼
  dist/claude/       dist/openai/        dist/gemini/
  SKILL.md           instructions.md     system_instructions.md
                     action.openapi.json function_declarations.json
                     tools.json
```

One source of truth, three idiomatic outputs. Fix the knowledge in one place; every model benefits.

## Skills in this repo

<!-- BEGIN:skills-table -->
| Domain | Skill | What it does |
| --- | --- | --- |
| `accounting` | **map-gl-accounts** | Map SKU.io's GL roles onto the customer's QuickBooks or Xero accounts, with sign-off |
| `accounting` | **map-product-accounts** | Turn a per-product GL sheet into a few account rules, with sign-off |
| `accounting` | **reconcile-supplier-statement** | Match a supplier's statement and bank payments to SKU.io's payables, and fix the gaps |
| `accounting` | **record-vendor-credit** | Record a supplier credit memo and apply it to an open bill |
| `integrations` | **manage-amazon-recovery** | Triage, file and follow up on Amazon reimbursement claims |
| `integrations` | **optimize-tiktok-listing-quality** | Diagnose and fix POOR/FAIR TikTok Shop listings toward GOOD, reviewed before it lands |
| `integrations` | **post-to-tiktok** | Upload a product video, post or schedule it on TikTok, and follow it to published |
| `integrations` | **remove-fba-stock** | Return or dispose of FBA stock, many SKUs per order |
| `integrations` | **request-integration-authorization** | Send an outside account owner a one-time link to connect an integration, then follow it |
| `inventory` | **adjust-inventory** | Increase / decrease / set on-hand stock at a warehouse |
| `inventory` | **set-initial-inventory** | Load opening stock per warehouse as an initial count on the inventory start date |
| `manufacturing` | **build-boms** | Create BOMs for manufactured products from the user's recipe sheet |
| `orders` | **create-sales-order** | Create a sales order with line items |
| `platform` | **connect-to-sku** | Authenticate, verify the token and tenant, and establish scopes before anything else |
| `platform` | **create-saved-view** | Create and favorite a saved view — columns, filters, sort — on any data table |
| `platform` | **create-workflow** | Build, validate, publish and test an automation workflow from a node/edge graph |
| `platform` | **sync-sops** | Reconcile your internal SOPs against what changed in SKU.io — automatically |
| `products` | **build-product-catalog** | Import products from a spreadsheet, price list, web page, or pasted text |
| `products` | **configure-bundles** | Turn bundle and kit listings into products with real components |
| `products` | **enrich-channel-content** | Amalgamate existing copy into channel-correct descriptions, reviewed before it lands |
| `products` | **find-matrix-opportunities** | Spot size/colour families hiding in a flat catalog and group them into matrix products |
| `products` | **find-product** | Resolve a product by SKU, barcode, or fuzzy search |
| `products` | **map-supplier-costs** | Fill missing supplier costs from price lists or past purchase orders |
| `products` | **publish-listing** | Draft, validate, and publish a listing to any sales channel |
| `products` | **update-catalog-pricing** | Apply a supplier's new price file to the existing catalog |
| `purchase-orders` | **create-purchase-order** | Create a replenishment PO for a supplier from a description or document |
| `purchase-orders` | **record-purchase-invoice** | Record a supplier invoice against a PO from the invoice document |
| `settings` | **edit-packing-slip-template** | Edit packing-slip templates without breaking the footer banner |
| `settings` | **edit-pdf-template** | Edit, preview, and visually QA any PDF document template — safely |
<!-- END:skills-table -->

_This table is generated by `npm run build` from each skill's `tagline` — don't edit it by hand._
Run the build to regenerate `dist/`, `dist/catalog.json` (the machine-readable index), and this table.

## Quickstart — use a skill

**Claude Code plugin** — inside Claude Code, no clone. You get every skill plus the hosted SKU.io MCP server:

```
/plugin marketplace add skuio/sku-skills
/plugin install sku-skills@sku-skills
```

**Claude, picking skills one at a time** — install into a directory Claude Code scans for skills. `dist/` is committed and the
installer uses only Node built-ins, so there's no build step and no `npm ci` (Node 18+):

```bash
git clone https://github.com/skuio/sku-skills && cd sku-skills

node tools/install.mjs --list                  # see what's available
node tools/install.mjs build-product-catalog   # → ~/.claude/skills/ (available in every project)
```

That pulls in the skills it hands off to (`find-product`, `create-saved-view`) plus `connect-to-sku`,
which every skill needs. To scope it to one project instead of your whole machine:

```bash
node tools/install.mjs build-product-catalog --project /path/to/project   # → <project>/.claude/skills/
node tools/install.mjs all                                               # everything
```

Then **work in your own project, not in this clone** — start a session there and describe the task
("import these products from this spreadsheet"). The skill is chosen from your request by its
`description`; you don't invoke it by name. Authentication is handled for you: every skill opens with
a **Step 0 — Connect first** that routes to `connect-to-sku`, which walks you through minting a
Personal Access Token with the right scopes and confirms the tenant before anything is written.

**The hosted MCP server** — to ask questions and make one-off changes without installing anything, add
`https://mcp.sku.io/mcp` to Claude, ChatGPT, Cursor or Gemini as a custom connector and sign in to SKU.io.
It serves many of these skills as tools and prompts. Steps for each app:
[Connect an AI assistant](https://www.sku.io/docs/guides/settings/developer/apps-and-webhooks/connect-an-ai-assistant/).

**OpenAI (Custom GPT)** — create a GPT, paste `dist/openai/products/find-product/instructions.md`
into *Instructions*, and import `action.openapi.json` under *Actions* (auth: API Key → Bearer,
your SKU.io PAT). For the API/Assistants, pass `tools.json` as your tool definitions.

**Grok Bot and cursor.directory** — `dist/plugin/` is the same skills in the [Open Plugins](https://open-plugins.com)
layout (`skills/<name>/SKILL.md`, `.cursor-plugin/plugin.json`, and `.mcp.json` naming the hosted
SKU.io MCP server), which plugin directories read when given this repo's URL. Each `SKILL.md` there
links to GitHub for its shared docs and examples, since a directory serves it on its own.

**Claude plugin directory** — `dist/claude-directory/` is the folder submitted to Claude's plugin directory,
as `skuio-operations`. It holds the skills that work entirely through the hosted MCP server (those with a
`CONNECTOR.md`), signed in with OAuth: no token, scripts or data files.

**Gemini** — use `system_instructions.md` as your Gem/system instructions and register
`function_declarations.json` with your function-calling loop.

In every case, authenticate with a SKU.io **Personal Access Token** (Bearer) against
`https://{tenant}.sku.io`. See [`shared/authentication.md`](./shared/authentication.md).

## Quickstart — add a skill

```bash
git clone https://github.com/skuio/sku-skills && cd sku-skills && npm ci
# create skills/<domain>/<name>/skill.yaml + INSTRUCTIONS.md  (copy an existing skill as a template)
npm run check      # validate + build
```

Full authoring rules are in [`SKILL_SPEC.md`](./SKILL_SPEC.md); the contribution flow (for humans
and agents) is in [`CONTRIBUTING.md`](./CONTRIBUTING.md) / [`AGENTS.md`](./AGENTS.md).

## Repository layout

```
skills/        canonical skills — the source of truth (edit these)
shared/        cross-cutting reference: auth, api overview, pagination, errors
schemas/       JSON Schema for skill.yaml
tools/         build.mjs (canonical → 3 targets) + validate.mjs
dist/          generated outputs — COMMITTED so skills install without a build; rebuild with npm run build
               (dist/plugin/ is the Open Plugins copy, dist/claude-plugin/ the Claude Code plugin,
               dist/claude-directory/ the Claude plugin directory edition)
```

## Hit a limit? Send us a PR

These skills are meant to be *used* — and to get better every time they fall short. If a skill
doesn't fully accomplish what you need (a missing step, a wrong endpoint, an unsupported case),
don't just work around it: **have your agent open a pull request to improve it.**

- Every generated skill ends with an **"Improve this skill"** footer explaining exactly this, so an
  agent sees the invitation right where it hit the wall.
- Edit the **canonical** skill under `skills/<domain>/<name>/`, run `npm run build`, and open a PR.
  External contributors fork the repo and PR from the fork; the full agent workflow is in
  [`AGENTS.md`](./AGENTS.md).
- We review every PR. The library evolves from real usage — your fix helps the next person's agent.

## About SKU.io

[SKU.io](https://sku.io) is an operations platform for e-commerce and wholesale — products,
inventory, orders, purchasing, fulfilment, returns, manufacturing, accounting, and integrations
with sales channels, 3PLs, and shipping providers. API reference: <https://developer.sku.io>.

## License

MIT — see [`LICENSE`](./LICENSE). Not an official SKU.io product warranty; community-maintained.
