---
inclusion: fileMatch
fileMatchPattern: ["lib/feed/**", "lib/opml.ts", "app/api/refresh/**", "app/api/subscriptions/**", "app/api/opml/**", "tests/fetch.test.ts", "tests/discover.test.ts"]
---

# Safe feed fetching

Feed URLs come from readers, web pages and OPML files. Treat every one as untrusted, including links found during discovery and redirect targets.

## The policy lives in one place

All outbound requests go through `fetchUrl` / `fetchFeedXml` in `lib/feed/fetch.ts`. Do not call `fetch` directly anywhere else on the server. Discovery, OPML import, subscribe and refresh all reuse it.

What it enforces, and must keep enforcing:

- `http:` and `https:` only.
- The host is checked before every request and every redirect hop: IP literals and DNS results in loopback, private, link-local (including `169.254.169.254`), CGNAT, multicast and reserved ranges are refused, for IPv4, IPv6 and IPv4-mapped IPv6.
- Redirects are followed manually (`redirect: 'manual'`), at most 5.
- 10 s per request, covering the body download; 5 MB body cap.
- No cookies or credentials are forwarded.

Known gap: the host check resolves DNS separately from `fetch`, so DNS rebinding between the two is not closed. Do not claim otherwise in docs.

## Rules for changes

- A new fetch path (discovery candidate, import, preview) calls `fetchUrl`. A test proves an unsafe URL on that path is refused and never requested.
- Blocked-address tests use IP literals as well as host names. The first version of the guard only checked DNS results and let `http://169.254.169.254/` through.
- XML parsing never expands entities. OPML rejects any `<!DOCTYPE` or `<!ENTITY`.
- Feed HTML is sanitised (`lib/feed/extract.ts`) before it is stored; it is rendered only from `content_readable`.
- Refresh and re-import only insert new entries (`insertEntries` ignores duplicates on `subscription_id, entry_key`). Never update or delete existing entries: read state and notes point at entry ids.
- Bound total work per request (discovery 20 s, refresh-all and OPML 40 s inside a 60 s function) and report what was not reached instead of timing out.
- Tests mock the network and DNS. They never hit the internet.
