---
name: request-integration-authorization
description: "Ask an outside account owner with no SKU.io login (Square, Stripe, Shopify, Amazon, QuickBooks and more) to connect or reconnect an integration: create a one-time authorization link, have SKU.io email it, then check, resend or revoke it. Use when someone else owns the account."
license: MIT
---

# Request Integration Authorization

Use this skill when an integration has to be connected by **someone who is not a SKU.io user**: the
owner of the Square, Stripe, Shopify, Amazon or QuickBooks account is a client, a business partner
or another department, and nobody on the SKU.io side can sign in to it. You create an
**authorization link**, SKU.io emails it to that person, they open it with no SKU.io login, read
what SKU.io will be able to do, sign in at the provider and approve. Then you check the link, resend
it or revoke it.

It maps to `/api/integration-authorization-links` (scopes `integrations:read` to look,
`integrations:write` to create, resend and revoke). The two `accounting` scopes are only for a link that
becomes a WooCommerce store's payout connection (worked example 2); every other step needs the
`integrations` pair alone.

Do not use it when the user can sign in to the provider themselves: they connect it in the app at
`https://{tenant}.sku.io/v2/integrations`, which takes a minute and emails nobody.

## Step 0 — Connect first

Every call below authenticates as a SKU.io **Personal Access Token** against one specific
tenant, so two things have to be true before Step 1: `$SKU_TENANT` and `$SKU_PAT` are set, and
that token actually carries `integrations:read`, `integrations:write`, `accounting:read`, `accounting:write`.

If you cannot confirm both, **run the `connect-to-sku` skill first** rather than trying a call
to see what happens. It mints the token, confirms the tenant is the one the user meant, and reads
the scopes back off the token — so a missing scope surfaces now, in one exchange with the user,
instead of as a `403` midway through with half the work already committed. If that skill is not
installed alongside this one, its instructions are at <https://github.com/skuio/sku-skills/tree/main/skills/platform/connect-to-sku>.

Never invent a tenant or a token, and never quietly fall back to a different tenant than the one
the user named. Writing to the wrong account is the one mistake here the API cannot undo for you.

## What you are sending, and to whom

- **An email to a real outside person.** With `send_email: true` SKU.io sends the owner a message
  from the merchant's account, at once. It cannot be unsent; revoking only stops the link working.
- **A link that is a credential.** Anyone holding the `url` can run the consent for that connection
  until it is used, revoked or expired. Treat it like a password.
- **One open link per target.** Creating a second link for the same target revokes the first
  (the exact rule is under Guardrails).

## Step 1 — Ask what the link can do: `supported`

Never work from a remembered list of integrations. Ask the account:

```bash
curl -sS "https://$SKU_TENANT.sku.io/api/integration-authorization-links/supported" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

```json
{ "data": [
  { "integration_id": 12, "integration_name": "TikTok Shop", "provider_label": "TikTok Shop",
    "required_permission": "integrations.update", "supported": true,
    "setup_schema": [
      { "key": "region", "label": "Market", "type": "select", "required": true,
        "options": [{ "value": "US", "title": "United States" }], "hint": "The TikTok Shop market the owner sells in.",
        "placeholder": null, "default": "US" }
    ],
    "owner_hint": "Sign in with the account that owns the shop. …",
    "permission_summary": ["Read your shop's orders, returns and cancellations", "…"] },
  { "integration_id": 31, "integration_name": "Square", "provider_label": "Square",
    "required_permission": "integrations.update", "supported": false, "setup_schema": [],
    "owner_hint": "Sign in with the Square account that owns the business …",
    "permission_summary": ["…"] }
] }
```

Read each row this way:

| Field | Meaning |
| --- | --- |
| `integration_id` | What you send as `integration_id` when creating the link. |
| `supported` | **Without** `integration_instance_id` in the query: can a link create a **new** connection? **With** it: can a link authorize **that** connection? |
| `setup_schema` | The keys of the `setup` object for a new connection. `required: true` fields must be sent; `type: "select"` fields take one of `options[].value`. Empty for a reconnect. |
| `required_permission` | The SKU.io permission the user needs to create this link (the same one that connects the integration in the app). |
| `owner_hint` | Who has to sign in at the provider. Tell the user, so they send it to the right person. |
| `permission_summary` | The list the owner sees under "SKU.io will be able to:". |

An integration missing from the list cannot be connected by link at all.

`supported: false` on the plain list means only "not as a new connection". Some integrations
authorize an existing connection only, so the connection is created first and the link is sent for
it; a few do the opposite and only create new ones. Ask about the connection itself before deciding:

```bash
curl -sS "https://$SKU_TENANT.sku.io/api/integration-authorization-links/supported?integration_instance_id=27" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

That returns the one row for connection 27's integration, answered for connection 27, including
the `permission_summary` for that connection. If `supported` is still `false`, stop and tell the
user a link cannot do this; do not try the create call to see what happens.

## Step 2 — Find the connection (reconnect, or an integration that needs one first)

`GET /api/integrations?filter[name]=<integration_name>` returns the integration with its
`integration_instances` (`id`, `name`). Match the connection by name. If several could be the one
the user means, show the candidates and ask. Never pick the first, and never guess an id.

```bash
curl -sS -G "https://$SKU_TENANT.sku.io/api/integrations" \
  --data-urlencode "filter[name]=TikTok Shop" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

Then check whether that connection already has an open link, because creating another one revokes
it:

```bash
curl -sS -G "https://$SKU_TENANT.sku.io/api/integration-authorization-links" \
  --data-urlencode "filter[integration_instance_id]=27" \
  --data-urlencode "filter[status]=pending,opened" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

If one is open and was sent to the same person, **resend it** (Step 6) instead of creating a new
one. If it went to someone else, tell the user that a new link will cancel it.

## Step 3 — Collect the recipient and the setup values

Ask the user for everything you do not have. Do not fill gaps yourself.

- **`recipient_email`**: only an address the user gave you, typed or pasted, for this request.
  Never build one from a name and a company domain, never take one from an old order, a contact
  record or the provider's public site. If you have no address, create the link without emailing
  (Step 5) and let the user send it.
- **`recipient_name`** (optional, max 120): used in the greeting.
- **`note`** (optional, max 1000): shown to the owner in the email and on the link page. Write it as
  the merchant speaking to the owner. Say what is being connected and why. No internal detail, no
  ids, no secrets.
- **`expires_in`**: `24h`, `3d` or `7d`. Default `7d`. Pick shorter when the user says the owner is
  waiting for it now.
- **`setup`** (new connections only): one value per `setup_schema` key. Ask the user for any
  required value you were not given (a shop domain, a region, which SKU.io store the orders belong
  to). Offer `options` as the choices. Do not default a `store_id` or a connection `name` silently.

## Step 4 — Confirm with the user before any email goes out

Show this, filled in, and wait for an explicit yes:

```
Send an authorization link?
  To:           Jordan Lee <jordan@northpeak-agency.example>
  Integration:  TikTok Shop
  Connection:   Acme TikTok Shop US (reconnect)        ← or "a new connection: <setup values>"
  Expires:      in 7 days
  Note:         "Please connect the Acme US TikTok Shop so orders start flowing into SKU.io."
  They will be asked to: <owner_hint>
  They will be told SKU.io can: <permission_summary, as a list>
  This emails Jordan now. Or I can create the link without emailing, for you to send yourself.
```

"Looks good", "yes" or "send it" is a yes. Silence, a question or a change to any line is not: show
the block again with the change. A yes covers this recipient and this connection only. If the email
address, the integration or the connection changes afterwards, confirm again.

## Step 5 — Create the link

```bash
curl -sS -X POST "https://$SKU_TENANT.sku.io/api/integration-authorization-links" \
  -H "Authorization: Bearer $SKU_PAT" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{
    "integration_id": 12,
    "integration_instance_id": 27,
    "recipient_name": "Jordan Lee",
    "recipient_email": "jordan@northpeak-agency.example",
    "note": "Please connect the Acme US TikTok Shop so orders start flowing into SKU.io.",
    "expires_in": "7d",
    "send_email": true
  }'
```

For a **new** connection, leave `integration_instance_id` out and send `setup` instead. See
[`examples/request-new-connection.json`](https://github.com/skuio/sku-skills/blob/main/skills/integrations/request-integration-authorization/examples/request-new-connection.json); the reconnect body
above is [`examples/request-reconnect.json`](https://github.com/skuio/sku-skills/blob/main/skills/integrations/request-integration-authorization/examples/request-reconnect.json).

**Without emailing:** send `"send_email": false` (or leave it out). `recipient_email` is then
optional. The response carries the `url`; hand it to the user for them to pass on, under the rules
in "Handling the link" below.

### Handle the response

- **`201`** → `{ "data": { "id", "status": "pending", "url", "expires_at", "emailed_at", … },
  "meta": { "emailed", "email_template_disabled", "email_held" } }`. Keep `data.id`; every later call uses it.
  - `meta.emailed: true` → tell the user it was emailed, to whom, and when it expires.
  - `meta.email_held: true` → **the owner did not get it.** This is a test (non-production) site
    whose mail sandbox keeps every email to an outside party in its Sandbox inbox. Tell the user,
    and give them `data.url` to send themselves.
  - `meta.emailed: false` with `send_email: true` → **the link exists but no email went out.** Say
    so plainly. If `meta.email_template_disabled` is `true`, the account has switched this email
    off: point the user to `https://{tenant}.sku.io/v2/settings/email-templates/integration_authorization_request`
    to turn it back on, or offer to give them the link to send themselves. Do not create a second
    link to "retry the email"; use resend (Step 6).
- **`422`** → the `errors` map names the field. Common ones: `recipient_email` ("Enter the owner's
  email to send the link, or create it without emailing."), `expires_in`, `integration_instance_id`
  ("That connection does not belong to this integration."), `setup.<key>` for a missing or refused
  setup value (a taken connection name, a shop domain that does not exist), and `integration_id`
  with "<Integration> cannot be connected with an authorization link." when the target is not
  supported, and `context` / `context.type` when a context is refused (worked example 2). Fix the
  named field; never resubmit the same body. See
  [`shared/errors.md`](https://github.com/skuio/sku-skills/blob/main/shared/errors.md).
- **`403`** → with a `required_scope` field the token lacks `integrations:write`. Without one, the
  user lacks the integration's `required_permission` from Step 1: name that permission to them.
- **`409`** "Another link for this connection is being created." → another create is in flight.
  Wait a few seconds, then list the connection's open links (Step 2) before trying again.

## Step 6 — Check, resend, revoke

**Check** with `GET /api/integration-authorization-links/{id}`:

```bash
curl -sS "https://$SKU_TENANT.sku.io/api/integration-authorization-links/41" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

| `status` | Label | What it means | What to do |
| --- | --- | --- | --- |
| `pending` | Awaiting owner | Created, the page has not been opened. | Nothing yet. If the user asks, resend. |
| `opened` | Opened by owner | The owner opened the page (or their mail scanner did) but has not finished. | Check `attempt_count` and `last_error` (below). |
| `completed` with `awaits_account: true` | Company to choose | The owner signed in but has not yet chosen which company or organisation to connect (Xero, for example). Nothing is connected yet. | Tell the user the owner still has to pick the company on the same page; do not report it as connected. |
| `completed` | Connected | The owner approved. `connected_account_label` names the account they connected; `integration_instance_id` is the connection (on a new-connection link, the one just created). `url` is now `null`. | Report the connected account to the user and ask them to confirm it is the right one. |
| `expired` | Expired | Past `expires_at` before the owner finished. | Offer a new link (Steps 4 and 5 again, with a new confirmation). There is no extend. |
| `revoked` | Revoked | Stopped before use. `revoked_reason`: `manual` (someone revoked it), `superseded` (a newer link for the same target replaced it) or `connected_in_app` (the connection was authorized inside SKU.io instead). | `superseded`: find the newer link. `connected_in_app`: nothing to do, it is connected. `manual`: ask before sending another. |

Opening the page does not use the link up. Only a finished consent does, so `opened` with
`attempt_count: 0` can be a mail scanner and tells you nothing about the person.

**A failed attempt** leaves the link open and records why. Read `last_error`,
`last_error_label` and `last_error_message`:

| `last_error` | What happened | What to tell the user |
| --- | --- | --- |
| `cancelled` | The owner pressed cancel at the provider. | They can open the same link and try again. Ask whether something on the consent screen worried them. |
| `provider_error` | The provider refused or errored; `last_error_message` has its words. | Pass the message on. The owner can try again with the same link. |
| `account_mismatch` | The owner signed in to a different account than the one this connection is for. | Name the right account (see `owner_hint`); same link, try again. |
| `already_connected_elsewhere` | That provider account is connected to a different SKU.io account. | The link cannot fix this. The owner has to disconnect it there first, or use another account. |
| `unavailable` | SKU.io could not start the consent (for example the provider app is not set up for that region). | Not the owner's fault and not fixed by resending. Report `last_error_message` to the user. |

The owner may start the consent at most **10 times an hour** per link; past that they see "Too many
attempts" and wait.

Do not poll in a loop. The person who created the link gets an in-app notice and an email from
SKU.io when it completes. Check when the user asks, or at most every few minutes while they are
waiting on it with you.

**Resend** the same link (same `url`, same expiry):

```bash
curl -sS -X POST "https://$SKU_TENANT.sku.io/api/integration-authorization-links/41/resend" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

A resend is another email to the outside person, so it needs the user's yes each time ("resend it"
is one). It is throttled to **20 resend requests an hour** for the caller. `200` returns
`emailed`, `email_held` and `email_template_disabled` as in Step 5: `emailed: false` means no email
went out, and `email_held: true` means a test site kept it in its Sandbox inbox.
`422` → the link has no recipient email (it was created without one; give the user the link
instead). `409` → the link is no longer open (completed, revoked or expired). `429` → stop, tell
the user, and wait for `Retry-After`; never loop on it.

A resend cannot change the address. To send to a different person, create a new link (which
revokes this one) after a fresh confirmation.

**Revoke** a link that went to the wrong person, is no longer wanted, or may have leaked:

```bash
curl -sS -X POST "https://$SKU_TENANT.sku.io/api/integration-authorization-links/41/revoke" \
  -H "Authorization: Bearer $SKU_PAT" -H "Accept: application/json"
```

`200` → `status: "revoked"`, `url: null`; it stops working at once, even if the owner is midway
through the provider's screens. Revoking an already revoked link returns it unchanged. `409` → it
was already used to connect, so there is nothing to revoke: the connection exists, and removing
access means disconnecting the connection in the app, which this skill does not do. Revoke without
asking only when the user has just told you the link went to the wrong person; otherwise ask.

## What the owner sees

Tell the user this so they can warn the owner what is coming:

1. An email from the merchant's SKU.io account: "<Merchant> asks you to connect <Integration>",
   with the note, a button, the expiry date and who should sign in. The wording is the account's
   own template, editable at
   `https://{tenant}.sku.io/v2/settings/email-templates/integration_authorization_request`.
2. A page on the merchant's SKU.io address, with no login: the merchant's name, the note, "SKU.io
   will be able to:" followed by `permission_summary`, the `owner_hint`, the expiry and a
   **Continue to <provider>** button.
3. The provider's own sign-in and consent screen. SKU.io never sees their provider password.
4. A "Connected" page naming the account they connected, or an error page that says what went
   wrong and, where it helps, offers **Try again**.

Quote `permission_summary` and `owner_hint` from Step 1 as they are. Do not describe the access from
memory or soften it: the owner will read the same list on the page.

## Handling the link

- **`url` is only returned to a caller who could send the link.** It is `null` when the token has
  no `integrations:write` scope, when the user lacks the integration's permission, and once the
  link is completed, expired or revoked. A `null` url on an open link is a permission answer, not
  an error to work around.
- Give the `url` only to the user you are working for, in this conversation, and only when they
  asked to send it themselves. Tell them to send it to the owner directly (email or a private
  message), not to a group channel, a ticket or a shared document.
- Never write a `url`, the token inside it, or `$SKU_PAT` to a log, a file, a commit, a ticket, a
  summary or another tool's input. When you report on a link, refer to it by its `id`.
- If a link was pasted somewhere it should not be, revoke it and create a new one.
- The link works once. It does not give the owner a SKU.io login or any view of the merchant's
  data.

## Worked example 1 — connect a new sales channel the client owns

*"Our agency runs the TikTok Shop. Ask Jordan there to connect it: jordan@northpeak-agency.example."*

1. `GET /api/integration-authorization-links/supported` → the TikTok Shop row has
   `integration_id: 12`, `supported: true` and a required `region` in `setup_schema`, with optional
   `name` and `store_id`.
2. The user did not say which market. Ask, offering the `region` options. They answer "US".
3. Show the Step 4 block (new connection, region US, 7 days, the note, the owner hint and the
   permission list). The user says "send it".
4. `POST /api/integration-authorization-links` with `integration_id: 12`, `setup: {"region": "US"}`,
   the recipient, the note, `expires_in: "7d"`, `send_email: true` → `201`, `data.id: 41`,
   `meta.emailed: true`. Tell the user it went to Jordan and expires in 7 days.
5. Later, "did Jordan do it?" → `GET /api/integration-authorization-links/41` →
   `status: "completed"`, `connected_account_label: "Acme Outdoor US"`,
   `integration_instance_id: 27`. Report that the shop "Acme Outdoor US" is connected and ask the
   user to confirm that is the right shop.

## Worked example 2 — the processor account that pays out a WooCommerce store belongs to someone else

*"Our WooCommerce store takes cards through Square, but the Square account is the owner's. We want
payouts booked from it. Her email is dana@mainstreetcoffee.example."*

A WooCommerce store reads its Square or Stripe payouts through a connection of that processor.
When someone else owns the processor account, send the link with a **`context`** naming the store:

```json
"context": { "type": "woocommerce_payout_connection", "integration_instance_id": 14, "provider": "square" }
```

`integration_instance_id` here is the **WooCommerce store's** connection id, and `provider` is
`square` or `stripe`. When the owner approves, SKU.io itself sets the store's
`payout_connections.<provider>` to the connection they authorized, exactly as picking it on the
store's Finance settings would. Nobody has to sign in to finish it.

A link with this context changes the store's accounting settings later, so creating it needs more
than a plain link: the `integrations.update` permission and the `accounting:write` scope on the
token, besides `integrations:write`. This example uses all four scopes: `integrations:read`,
`integrations:write`, `accounting:read`, `accounting:write`. Without them the create is a `422` on
`context` ("Linking a payout connection to a store needs permission to update integrations and, for
an API token, the accounting write scope.").

### Square: two calls (create the connection, then the link)

Square links authorize an existing connection only, so a payments-only Square connection is
created first.

1. **Find the store.** `GET /api/integrations?filter[name]=WooCommerce` → the store's connection,
   say `id: 14`. With several stores, ask which.
2. **Read the store's current settings.** `GET /api/woo-commerce/14/finance-settings`.
   - `data.payout_connections.square` already holds an id → a Square connection is linked. Stop
     and ask: replacing a store's payout source is the user's decision.
   - `data.payout_connection_links.square` is not `null` → a link for this store is already open
     (it shows `id`, `status`, `recipient_name`, `recipient_email`, `sent_at`, `opened_at`,
     `expires_at`, `last_error_label`, and the Square connection as `integration_instance_id`).
     Tell the user who it went to and when; resend that one (Step 6) rather than starting again.
3. **Create the payments-only Square connection** (permission `integrations.create`). Ask the user
   for the name and confirm before posting; this creates a connection but emails nobody.

   ```bash
   curl -sS -X POST "https://$SKU_TENANT.sku.io/api/square/instances" \
     -H "Authorization: Bearer $SKU_PAT" \
     -H "Content-Type: application/json" -H "Accept: application/json" \
     -d '{ "name": "Square payouts (Main Street Coffee)", "purpose": "payments_only",
           "environment": "production", "auth_method": "oauth" }'
   ```

   `201` → `data.id` (say `58`), `purpose: "payments_only"`, `is_authorized: false`. A `422` on
   `name` means another connection of any integration already has that name: choose another, or
   check whether an earlier attempt already created this connection and reuse it.
4. **Ask what a link for that connection will show.**
   `GET /api/integration-authorization-links/supported?integration_instance_id=58` → the Square
   row with `supported: true`, the `owner_hint`, and the `permission_summary` for this connection.
   A payments-only connection asks Square for less than a sales channel, and the list says so:
   reading the business profile and locations, payments and refunds, and payouts. Use the list as
   returned in the confirmation.
5. **Confirm, then send** (Steps 4 and 5). Add one line to the confirmation block: "When Dana
   approves, this Square account becomes the payout source of <store name>." Then:

   ```bash
   curl -sS -X POST "https://$SKU_TENANT.sku.io/api/integration-authorization-links" \
     -H "Authorization: Bearer $SKU_PAT" \
     -H "Content-Type: application/json" -H "Accept: application/json" \
     -d '{
       "integration_id": 31,
       "integration_instance_id": 58,
       "recipient_name": "Dana Ortiz",
       "recipient_email": "dana@mainstreetcoffee.example",
       "note": "Please let SKU.io read the Square payouts for Main Street Coffee so we can book them in the accounts.",
       "expires_in": "7d",
       "send_email": true,
       "context": { "type": "woocommerce_payout_connection", "integration_instance_id": 14, "provider": "square" }
     }'
   ```

   The same body is [`examples/request-woocommerce-square-payouts.json`](https://github.com/skuio/sku-skills/blob/main/skills/integrations/request-integration-authorization/examples/request-woocommerce-square-payouts.json).
   `integration_id` is Square's, from step 4; the two `integration_instance_id`s differ on purpose
   (top level: the Square connection, `58`; inside `context`: the store, `14`).

### Stripe: one call

Stripe links can create the connection, so there is nothing to create first. Leave the top-level
`integration_instance_id` out, name the new connection in `setup`, and send the same context with
`provider: "stripe"`:

```bash
curl -sS -X POST "https://$SKU_TENANT.sku.io/api/integration-authorization-links" \
  -H "Authorization: Bearer $SKU_PAT" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{
    "integration_id": 9,
    "recipient_name": "Dana Ortiz",
    "recipient_email": "dana@mainstreetcoffee.example",
    "note": "Please let SKU.io read the Stripe payouts for Main Street Coffee so we can book them in the accounts.",
    "expires_in": "7d",
    "send_email": true,
    "setup": { "name": "Stripe payouts (Main Street Coffee)" },
    "context": { "type": "woocommerce_payout_connection", "integration_instance_id": 14, "provider": "stripe" }
  }'
```

Before it, do steps 1 and 2 above reading the `stripe` entries, take `integration_id` and the
permission list from the Stripe row of the plain `supported` call, and confirm with the user
(Step 4) as for Square. The same body is
[`examples/request-woocommerce-stripe-payouts.json`](https://github.com/skuio/sku-skills/blob/main/skills/integrations/request-integration-authorization/examples/request-woocommerce-stripe-payouts.json).

### Check it worked (both processors)

Read the store's settings again: `GET /api/woo-commerce/14/finance-settings`.

| What you see | Meaning | What to do |
| --- | --- | --- |
| `payout_connection_links.<provider>` holds the link, `payout_connections.<provider>` is `null` | Still waiting on the owner. `status`, `opened_at` and `last_error_label` say how far they got. | Nothing, or resend if the user asks. |
| `payout_connection_links.<provider>` is `null` **and** `payout_connections.<provider>` holds a connection id | The owner approved and the store now reads that processor's payouts through the connection. | Read the link (`GET /api/integration-authorization-links/{id}`), report `connected_account_label`, and have the user confirm it is the store's account. Done. |
| Both are `null` | The link is no longer open and nothing was attached. | Read the link by id. `expired` or `revoked`: offer a new one. `completed`: see below. |

`payout_connection_links` never carries the link's URL; read that from the link itself, under the
rules in "Handling the link".

A link that is `completed` while `payout_connections.<provider>` is still `null` was authorized but
not attached. On a live account the usual reason is a **test-mode account**: a Square sandbox or a
Stripe test-mode connection is never attached to a live store. Tell the user; the owner has to
authorize the live account, through a new link.

**A shared account stays held.** If the account the owner authorized already pays out another
WooCommerce store, the connection is attached but nobody books that account's payouts until one
store is chosen as its owner. It shows in the settings as an entry in `shared_accounts`
(`provider`, `account_id`, `instance_ids`, `owner_instance_id: null`). Show the user the stores in
`instance_ids` and ask which one books the account. This is the one case where you write the
settings yourself, after their answer (scope `accounting:write`, permission `integrations.update`):

```bash
curl -sS -X PUT "https://$SKU_TENANT.sku.io/api/woo-commerce/14/finance-settings" \
  -H "Authorization: Bearer $SKU_PAT" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{ "shared_account_owner": { "square:MLKV1XY23ABCD": 14 } }'
```

The key is `<provider>:<account_id>` from `shared_accounts`, the value one of its `instance_ids`.
Send only that field; nothing else in the store's finance settings changes. Never set
`payout_connections` by hand to finish a link: if the link did not attach it, find out why.

Attaching the connection does not turn payout booking on. Whether the store books revenue per
payout (`accounting_sync_mode`, `payout_processors`, the start date and the deposit accounts) is a
separate accounting choice: report what the settings say and leave them alone unless asked.

## Guardrails

- **No email without a yes.** `send_email: true` and every resend contact a real outside person.
  Show the recipient, integration, connection, expiry and note first (Step 4) and wait for an
  explicit yes. Always offer the no-email option.
- **Never invent an email address,** a connection id, an `integration_id` or a `setup` value. Ask.
- **One open link per target.** A new link for an existing connection revokes that connection's
  open link (`superseded`), whatever its recipient or context. A new-connection link is revoked
  only by another for the same integration with the same `setup` values **and** the same `context`,
  so links for two different stores, or a plain link and a store's payout link, stay open side by
  side. Authorizing the connection inside SKU.io revokes its open links too (`connected_in_app`).
  Look before you create (Step 2).
- **The link is a credential.** Keep it out of shared channels, logs, files and summaries; refer to
  links by `id`. Revoke on any doubt.
- **Not idempotent.** A retried create makes a second link and revokes the first, and with
  `send_email: true` sends a second email. After a timeout, list the connection's links before
  doing anything.
- **Check who connected.** A completed link proves someone approved, not that it was the right
  account. Report `connected_account_label` and have the user confirm it.
- **A context changes accounting settings.** A link with a `context` attaches the authorized
  account to a store's payouts with no further click. Name the store in the confirmation, and send
  a context only when the user asked for that store's payouts.
- **Stay in scope.** This skill does not disconnect or delete a connection, change what an
  integration syncs, switch a store to payout booking, or edit the email template. Point the user to
  `https://{tenant}.sku.io/v2/integrations` for those.
- **Respect `429`.** Resend is limited to 20 requests an hour. Back off for `Retry-After` and tell
  the user; do not create a new link to get around it.

## Links into the SKU.io app

When you point the user at a record or page in the SKU.io web app, use only a link this skill
gives, with `{tenant}` and the id substituted. Never build one from the API path or by analogy
with another link: the app's pages are not named after the API, and a guessed link is a 404.
If this skill gives no link for what you made, report its id and where to find it in the app.

## API operations

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/integration-authorization-links/supported` | The integrations an authorization link can be created for. Each row has integration_id, integration_name, provider_label, required_permission (the SKU.io permission the user needs to create the link), supported, setup_schema (the setup fields the create call takes: key, label, type, required, options, hint, default), owner_hint (who must sign in at the provider) and permission_summary (what the owner is told SKU.io will be able to do). Without integration_instance_id every row answers for a NEW connection; with it the one row for that connection's integration answers for a reconnect of it. |
| `GET` | `/api/integrations` | Every integration with its existing connections (integration_instances: id, integration_id, name). Use it to find the id of the connection a link should authorize. |
| `GET` | `/api/integration-authorization-links` | Authorization links, newest first, in the standard paginated envelope. Use it to see whether a connection already has an open link before creating another. |
| `POST` | `/api/integration-authorization-links` | Create a one-time authorization link and, with send_email true, email it to the owner. Returns 201 with the link in data (id, status, url, expires_at, emailed_at) and meta.emailed / meta.email_template_disabled / meta.email_held (true on a test site whose mail sandbox kept the email, so the owner never got it). Creating a link for a target that already has an open link revokes the older one (revoked_reason superseded): the same connection, or a new connection of the same integration with the same setup and the same context. |
| `GET` | `/api/integration-authorization-links/{integrationAuthorizationLink}` | One link with its status (pending, opened, completed, expired, revoked), status_label, awaits_account (true when the owner signed in but has not chosen the company to connect yet: status is completed and status_label "Company to choose", but nothing is connected), url (only while open), expires_at, emailed_at, opened_at, attempt_count, last_attempt_at, last_error / last_error_label / last_error_message, completed_at, connected_account_label, integration_instance_id (on a completed new-connection link, the connection it created), revoked_at and revoked_reason. |
| `POST` | `/api/integration-authorization-links/{integrationAuthorizationLink}/resend` | Email an open link to its recipient again; the url and expiry do not change. Returns emailed, email_template_disabled, message and the link. 422 when the link has no recipient email, 409 when it is completed, revoked or expired, 429 past 20 requests an hour. |
| `POST` | `/api/integration-authorization-links/{integrationAuthorizationLink}/revoke` | Revoke a link so its url stops working at once. A link already revoked comes back unchanged; 409 when it was already used to connect. |
| `POST` | `/api/square/instances` | Create a Square connection for the owner to authorize. Square links only authorize an existing connection, so this comes first. With purpose payments_only the connection only reads payments and payouts (the payout source of a WooCommerce store) and syncs no catalog, orders, inventory, customers or refunds. Returns 201 with data.id, is_authorized, purpose and linked_stores. |
| `GET` | `/api/square/instances/{squareIntegrationInstance}` | One Square connection: is_authorized, granted_scopes, merchant_id, purpose and linked_stores (the WooCommerce stores that read their Square payouts through it). |
| `GET` | `/api/woo-commerce/{integrationInstance}/finance-settings` | How one WooCommerce store books its revenue. payout_connections is {stripe: id, square: id}: the Stripe and Square connections the store reads payouts through (null = none linked). payout_connection_links is {stripe, square}: the open authorization link sent for each processor, or null (id, status, status_label, integration_instance_id, recipient_name, recipient_email, sent_at, opened_at, created_at, expires_at, last_error_label; never the url). When the owner approves, the link entry becomes null and payout_connections holds the connection id. shared_accounts lists processor accounts more than one store uses (provider, account_id, instance_ids, owner_instance_id). Also accounting_sync_mode, payout_processors and payout_sync_errors. 404 when the id is not a WooCommerce store. |
| `PUT` | `/api/woo-commerce/{integrationInstance}/finance-settings` | Change a WooCommerce store's finance settings; only the fields sent change. Used here only to choose which store books a processor account that several stores share. |

## Authentication

Every request authenticates with a SKU.io **Personal Access Token** sent as a Bearer token:

```http
Authorization: Bearer <YOUR_SKU_PAT>
```

- **Base URL:** `https://{tenant}.sku.io` — replace `{tenant}` with your account subdomain.
  The subdomain may itself contain a dot (beta and staging accounts often do), so take
  **everything** before `.sku.io` in the URL you sign in at, not just the first label.
- **Required scopes:** `integrations:read`, `integrations:write`, `accounting:read`, `accounting:write`

Mint a token under **Settings → Developer → Personal Access Tokens** in the SKU.io web app.
See [`shared/authentication.md`](https://github.com/skuio/sku-skills/blob/main/shared/authentication.md) for the full flow.

> The `examples/` files this skill refers to are at <https://github.com/skuio/sku-skills/blob/main/skills/integrations/request-integration-authorization/>. Fetch the ones you need from there.


---

## Improve this skill

Did this skill fall short—an unclear step, a wrong endpoint, or something it couldn't finish? Don't
just work around it: capture what was off and open a pull request so the next agent does better.

- Repo: <https://github.com/skuio/sku-skills>
- Edit the **canonical** skill under `skills/<domain>/<name>/` (not this generated file), then run
  `npm run build` and open a PR. External contributors: fork the repo and PR from the fork.
- The full agent workflow is in [`AGENTS.md`](https://github.com/skuio/sku-skills/blob/main/AGENTS.md).

Your agent can do this end to end. The library gets better every time someone sends a fix.
