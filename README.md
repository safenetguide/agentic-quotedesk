# QuoteDesk

The MRDX studio rate card, as a website that people and their AI agents can both use.

A visitor reads the prices, or asks the assistant. The assistant prices a job from this
page's own rules, shows the line items, and, once the visitor agrees, holds one of the
two daily delivery slots and writes a quote with a number. The price rules live in
`app.js` and nowhere else: the page's own buttons and the agent's tools call the same
methods.

## What is in here

- `index.html`, `styles.css`, `assistant.css` — the page and the assistant's styling.
- `app.js` — the studio's rules: the rate card, the delivery slots, the price and the
  quote. It exports `App.page` for the page and for the agent's actions.
- `site-actions.js` — the four actions the agent may call: `get_rate_card`,
  `get_site_state`, `estimate_quote` (all reads) and `issue_quote` (irreversible, so the
  browser asks the visitor first).
- `site.js` — mounts the assistant in the page and writes the confirmation dialog.
- `quotedesk.hocon` — the agent network: a front agent that prices and quotes, and a
  `rate_advisor` specialist that answers what the studio sells, its rules and which days
  are free.
- `quotedesk.network.json`, `agent-manifest.json`, `agent-mcp.json`, `links.json`,
  `.well-known/` — the public files another agent site reads. Generated: do not edit by
  hand.
- `bridge/` — the actions this site shares with other agent sites: the three reads, so a
  partner's assistant can quote a real figure. Holding a slot happens only on this page.
- `runtime/` — the challenge's browser runtime, copied unchanged (Apache 2.0, see
  `LICENSE-runtime-Apache-2.0.txt`). It runs the network in the visitor's browser on the
  visitor's own model key. The site pays for no model calls.
- `tests/` — integration tests that drive the real runtime and the real page code with a
  scripted model.

## Build and test

```shell
node ../aw/skills/agentify-website/scripts/build_network.mjs quotedesk.hocon --manifest agent-manifest.json
node ../aw/skills/agentify-website/scripts/build_network.mjs quotedesk.hocon --manifest agent-manifest.json --check
node --test "tests/*.test.mjs"
node ../aw/skills/agentify-website/scripts/serve_site.mjs . --port 8080
```

## Prices

1,500 EGP for an Arabic video ad and 149 USD for an English one for a US brand are the
studio's published prices. The rules around them (two slots a day, a 25% rush fee under
four days, fourteen days of delivery window, two revision rounds, a 48-hour hold) are in
`RULES` in `app.js`, in one place, so they can change without touching anything else.
