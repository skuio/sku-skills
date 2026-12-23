---
name: connect-to-sku
description: "Connect Claude to a SKU.io account and check what it may do. Use before the first SKU.io task in a session, when the user asks to connect or sign in to SKU.io, or when a SKU.io tool says access is missing."
license: MIT
---

# Connect to SKU.io

Use this skill to make sure Claude is signed in to the right SKU.io account, with the access the job needs.

## Steps

1. Call `whoami`. It returns the user, the account (tenant) and the scopes this connection holds.
2. If the SKU.io tools aren't there, or the call says sign-in is needed, ask the user to connect: in Claude
   Code run `/mcp`, choose `sku` and sign in; in the Claude app, open the SKU.io connector and select
   Connect. SKU.io opens in the browser, where they pick the account and what Claude may do.
3. Tell the user which account you're connected to, and confirm it's the one they meant. People with a test
   account and a live one connect the wrong one easily.
4. Compare the scopes with the job. `{area}:read` lets you look things up; `{area}:write` lets you make
   changes. If one is missing, say which area and ask the user to disconnect, connect again and turn on
   "Allow changes" for it. Do this before starting, not halfway through.

## When a call is refused

| What it says | What it means |
| --- | --- |
| `scope_required` | The connection wasn't given that area. The user reconnects and grants it. |
| A permission error | The user's own SKU.io role doesn't allow it. An admin on their account changes roles. |
| Changes are turned off | The account doesn't let AI assistants make changes. An admin turns it on in SKU.io under Settings → Developer → MCP Server. |
| `endpoint_not_allowed` | That change isn't available to assistants. Tell the user to make it in SKU.io. |

Don't look for a way around a refusal, and never ask the user to paste a password or a token into the chat.
