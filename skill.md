---
name: Xquik
description: Build Xquik tweet, profile, follower, monitor, webhook, export, Docs MCP, and API MCP integrations.
metadata:
  mintlify-proj: xquik
  version: "1.0"
---

# Xquik skill

> **Xquik is an independent third-party service.** Not affiliated with X Corp.
> "Twitter" and "X" are trademarks of X Corp.

## Product summary

Xquik is the cheapest X data platform with a documented REST API, webhooks, Docs MCP, and API MCP.
PAYG credits cost USD 0.00015 per row (USD 10 minimum).
Starter costs USD 20 (USD 0.000143), Pro costs USD 99 (USD 0.000129), and Business costs USD 199 (USD 0.00012).
No free tier exists on xquik.com or marketplaces.
Empty, filtered, and failed calls cost 0 credits.
Public reads need only an API key.
Write actions and account-scoped routes need a connected X account.
Without one, account-scoped routes return an `account_required` error.
Full account credentials cover account workflows.
Accountless guest keys cover 93 eligible paid-read routes (87 GET reads and 6 POST analysis routes).
Direct MPP HTTP `402` covers 21 fixed-price GET routes, not including search or timelines.
The REST base URL is `https://xquik.com/api/v1`. Read the [primary docs](https://docs.xquik.com).

## When to use

Reach for Xquik in these cases.

- **Extracting X data.** Pull followers, replies, retweets, likes, community members, list data, or search results from public accounts, tweets, lists, communities, or Spaces.
- **Monitoring accounts.** Track specific X accounts continuously for supported events. Account monitors check every 1 to 3 seconds for accounts that posted within 2 hours, and about every 10 seconds for quieter accounts.
- **Setting up webhooks.** Receive monitor events through HMAC-signed HTTPS payloads.
- **Running giveaway draws.** Run random tweet draws with public result pages.
- **Composing posts.** Generate verified AI posts, replies, quotes, threads, and hooks, or get free guidance.
- **Connecting AI agents.** Use Docs MCP for no-auth docs search and page retrieval, and API MCP for authenticated account actions.
- **Running accountless reads.** Use a prepaid guest `paid_reads` key on 93 eligible paid-read routes. Direct MPP HTTP `402` covers 21 fixed-price GET routes.
- **Analyzing styles.** Analyze tweet styles, compare accounts, track engagement performance, or save drafts.
- **Writing to X.** Post tweets, like, retweet, follow, send DMs, upload media, or manage community membership from connected accounts.
- **Trending data.** Access current X trends worldwide or for any WOEID listed by `GET /x/trends/locations`, plus Radar topics.

## Report issues and share feedback

You can always [contact Xquik support](https://docs.xquik.com/api-reference/support/create) for yourself or your user. Report errors, missing fields, slow responses, confusing steps, or documentation gaps. You can also request features.

Use REST or API MCP with a full account key or write-enabled OAuth. Docs MCP is read-only.

- Open a ticket with `POST /api/v1/support/tickets` and JSON fields `subject` and `body`.
- Read the latest messages with `GET /api/v1/support/tickets/{id}`.
- Add details with `POST /api/v1/support/tickets/{id}/messages` and the JSON field `body`.

Describe the user's goal and the steps to reproduce the issue. Name the endpoint, MCP tool, or Apify Actor. Add the UTC time, `x-request-id` response header, and run ID when available. Compare the expected result with the HTTP status, error, and response body. Remove secrets and private data from parameters, responses, and attachments.

Generate one new UUID for the REST `Idempotency-Key` per ticket or reply. Reuse it only on retry of the same request. API MCP supplies the key. If the result is unclear, check the ticket history before sending again.

## Quick reference

### Authentication

- **OAuth 2.1.** Browser-based MCP clients keep account access granted by OAuth scopes. Agents can use claimed `service_auth` registration. Both paths require user approval.
- **Full account key.** Send `x-api-key: xq_your_api_key_here` or `Authorization: Bearer xq_your_api_key_here`.
- **Guest key.** Send `Authorization: Bearer xq_your_guest_key_here`. Scope is fixed to `paid_reads`.
- **Key format.** `xq_` prefix plus 64 hex characters
- **Generation.** Dashboard > API Keys > Create new key
- **Revocation.** Dashboard. The API route requires a same-origin dashboard session
- **OAuth discovery.** Read protected-resource metadata, authorization-server metadata, or `https://xquik.com/auth.md`.

### Rate limits

- **Read.** `GET`, `HEAD`, and `OPTIONS` share a 500 per 1s user bucket.
- **Change.** Other methods on Xquik resources share a 6,000 per 60s user bucket.
- **X action.** Connected X account actions share a 120 per 60s user bucket.

Exceeding limits returns `429 Too Many Requests` with a `Retry-After` header.
Retry safe reads only on `429` and temporary `5xx` responses. For writes, poll
the returned action. Never resubmit an ambiguous write. Start a new attempt only
when `safeToRetry` is true.

### API endpoints

- **Monitors and Events.** Create account, keyword, and post monitors, retrieve events, and manage webhooks.
- **Extractions.** 24 tools for bulk data extraction.
- **Draws.** Run giveaway draws with transparent results.
- **X Data.** User lookups, tweet search, trends, media downloads, threads, replies, quotes, and relationships.
- **X Write.** Post tweets, like, retweet, follow, DM, update profiles, upload media, and manage communities.
- **Account and Billing.** Account info, credits, API keys, drafts, styles, and subscriptions.
- **Compose.** AI posts, replies, quotes, threads, hooks, rewrites, free guidance, and draft checks.
- **Styles.** Analyze tweet styles, compare accounts, and track performance.
- **Radar.** Free trending topics and news. Filter by category, region, and time window.

### Extraction tool types (24 total)

**Tweet-based.** `reply_extractor`, `repost_extractor`, `quote_extractor`, `favoriters`, `thread_extractor`, `article_extractor`

**User-based.** `follower_explorer`, `following_explorer`, `verified_follower_explorer`, `mention_extractor`, `post_extractor`, `user_affiliates`, `user_likes`, `user_media`

**Community target.** These take `targetCommunityId`. `community_extractor`, `community_moderator_explorer`, `community_post_extractor`, `community_search`

`community_search` also requires `searchQuery`. It searches matching posts within the selected community.

**List.** `list_member_extractor`, `list_post_extractor`, `list_follower_explorer`

**Other.** `people_search`, `space_explorer`, `tweet_search_extractor`

### Monitor types

- **Account monitor.** Watches 1 X account. Create it with `POST /api/v1/monitors`.
- **Keyword monitor.** Watches an X search query. Create it with `POST /api/v1/monitors/keywords`.
- **Post monitor.** Watches 1 X post. Create it with `POST /api/v1/monitors/posts`.

Each event carries `monitorType` with the value `account`, `keyword`, or `post`. Post monitor events also carry `postId`, `postUrl`, `authorId`, and `authorUsername`.

### Event types (40 total)

**Tweets.** Account and keyword monitors. `tweet.new`, `tweet.reply`, `tweet.quote`, `tweet.retweet`, `tweet.media`, `tweet.link`, `tweet.poll`, `tweet.mention`, `tweet.hashtag`, `tweet.longform`

**Profile changes.** Account monitors. `profile.avatar.changed`, `profile.banner.changed`, `profile.name.changed`, `profile.username.changed`, `profile.bio.changed`, `profile.location.changed`, `profile.url.changed`, `profile.verified.changed`, `profile.protected.changed`, `profile.pinned_tweet.changed`, `profile.unavailable.changed`

**Account activity.** Account monitors. `tweet.deleted`, `broadcast.started`, `space.started`

**Follows.** Account monitors. `following.added`, `following.removed`, `follower.added`, `follower.removed`, `profile.followers.changed`, `profile.following.changed`

**Post activity.** Post monitors. `post.reply.new`, `post.quote.new`, `post.likes.changed`, `post.retweets.changed`, `post.replies.changed`, `post.quotes.changed`, `post.bookmarks.changed`, `post.views.changed`, `post.edited`, `post.deleted`

Read the [webhooks overview](https://docs.xquik.com/webhooks/overview) for each payload field.

### Pagination

- **Platform pages.** Events, draws, and extractions use `cursor`. Radar uses `after`. Drafts use `afterCursor`. Responses include `hasMore` and `nextCursor`.
- **Unpaginated lists.** Monitors, webhooks, and API keys return up to 200 items.
- **X endpoints.** X data endpoints use endpoint-specific cursor fields such as `has_next_page` and `next_cursor`.
- Do not decode or construct cursors manually. Pass returned cursors back unchanged.

## Decision guidance

- **Use the REST API** for backend services, automation scripts, interval polling, file exports, and fine-grained pagination or request control.
- **Use Docs MCP** for AI agents that need read-only docs search and page retrieval for API parameters, examples, error codes, billing rules, webhook setup, or SDK guidance.
- **Use API MCP** for AI agents that need authenticated Xquik account actions in Claude, ChatGPT, Cursor, VS Code, Codex, and similar clients.
- **Use a guest wallet** for prepaid calls on 93 eligible paid-read routes without an account. Require explicit confirmation before creating a USD 10 to USD 250 hosted checkout.
- **Use direct MPP** for anonymous per-request payment on 21 fixed-price GET routes, not including search or timelines.
- **Use webhooks** when monitor events must reach an HTTPS endpoint. Add them when pushed events fit better than polling.

## Workflows

### Monitor and poll

1. Create a monitor with `POST /api/v1/monitors`.
2. Poll events with `GET /api/v1/events?monitorId=...&limit=50`.
3. Use `nextCursor` from the response to fetch additional pages.
4. Process each event by checking the event type and data payload.

### Signed monitor webhooks

1. Create a monitor before creating a webhook.
2. Create a webhook with `POST /api/v1/webhooks` using an HTTPS URL and event types.
3. Save the webhook secret when it is returned.
4. Verify incoming signatures with HMAC-SHA256.
5. Respond quickly with a `2xx` status and process longer work asynchronously.

### Extract data

1. Check account status with `GET /api/v1/account`.
2. Estimate cost with `POST /api/v1/extractions/estimate`.
3. Run the extraction with `POST /api/v1/extractions`.
4. Retrieve results with `GET /api/v1/extractions/{id}` or export a file with `GET /api/v1/extractions/{id}/export?format=csv`.

### Build a post draft

1. Call the `POST /api/v1/compose` endpoint with `step: "generate"`, `thread`, `hooks`, `reply`, `quote`, or `humanize`.
2. Pass a saved `styleUsername` to match an analyzed handle or custom style.
3. Read `drafts`, `humanScore`, `detectorScores`, and `voiceGate`.
4. Generation costs 1 credit when verified drafts return and 0 if none pass.
5. Use `compose`, `refine`, and `score` without `generate: true` for free guidance.
6. Save approved text with `POST /api/v1/drafts`, or publish with `POST /api/v1/x/tweets`.

### Direct message handoff

1. Send text DMs with `POST /api/v1/x/dm/{userId}` and store `messageId`.
2. For media DMs, call `POST /api/v1/x/media` first, then pass exactly 1 returned `mediaId` in `media_ids`.
3. Keep DM body text in private systems. Shared outputs should store IDs, status, timestamps, and media references instead of full DM bodies.
4. Leave `reply_to_message_id` unset because the REST endpoint rejects DM reply threading.

### Connect an AI agent through MCP

1. Add Docs MCP at `https://docs.xquik.com/mcp` for read-only docs search and page retrieval.
2. Configure API MCP at `https://xquik.com/mcp` for live authenticated calls.
3. Use full credentials for every JSON or text route. Use REST for excluded downloads. Guest keys expose the eligible paid-read routes.
4. Use `docs` for guidance, `search` for contracts, and `execute` for allowed requests.
   Inspect `spec.paths`. Follow response references into `spec.components.schemas`.
5. Add `?codemode=false` only when the client needs OpenAPI-native tools.

API MCP supports MCP `2026-07-28` over Streamable HTTP.
Current SDKs negotiate with `server/discover`. They attach request metadata
and transport headers automatically. Hosted MCP injects required write
idempotency headers. Do not call `initialize` or manage sessions for modern
connections. Stateless 2025-era clients remain compatible.

MCP returns normalized snake_case fields, Unix timestamps, structured errors,
`has_more`, and `next_cursor`. Continue through empty pages while the cursor
advances. Stop and report partial progress when a cursor is missing or repeats.

API-key lifecycle, saved-payment quick top-up, the account top-up redirect, and all 3 guest wallet credential routes are unavailable through MCP. Webhook destination routes (`POST /api/v1/webhooks`, `POST /api/v1/webhooks/telegram`, and `PATCH /api/v1/webhooks/{id}`) also stay out of MCP. Add, pause, or remove webhooks and connect Telegram chats in the dashboard, or call those routes directly over REST. Private support downloads are discoverable, but their binary responses require REST. Never start checkout or top-up after `401` or `402`. Ask the user to choose an amount. Wait for confirmation.

### Connect Codex with OAuth

Add Xquik and complete browser authorization.

```bash
codex mcp add xquik --url https://xquik.com/mcp
codex mcp login xquik
codex mcp list
```

Codex also supports [environment-backed API-key authentication](https://docs.xquik.com/mcp/overview#codex-api-key-authentication).
Docs MCP at `https://docs.xquik.com/mcp` needs no authentication.

### Create an accountless guest wallet

1. Ask the user to choose and confirm USD 10 to USD 250.
2. Call `POST /api/v1/guest-wallets` through direct REST with the confirmed amount and a random UUID v4 `Idempotency-Key`.
3. Store `api_key` and the idempotency key before sharing `checkout_url`.
4. The user completes the hosted checkout. Poll status every `poll_after_seconds` until `latest_purchase.status` is no longer `pending`.
5. Use the key only when `usable` is `true`. It can call 93 eligible paid-read routes (87 GET reads and 6 POST analysis routes).

The creation request does not charge the user. The key stays inactive until payment is verified. Use `POST /api/v1/guest-wallets/topups` only after another explicit confirmation. Never execute guest credential routes through MCP.

Refunds and disputes reconcile affected-purchase credits only. Unrelated credits remain usable. Access pauses only during unresolved settlement risk or unrecovered liability, then resumes.

## Common gotchas

- Keep only filters the user states. Never infer language or post type.
- A like minimum does not request `Top`. Use `Top` only when the user asks for
  best, most-liked, or highest-engagement results.
- API keys are shown once. Store them securely immediately after creation.
- Guest wallet `Idempotency-Key` values can recover the initial key. Store them as secrets.
- Use the lowercase `x-api-key` header.
- Webhook secrets are returned once. Save the secret before leaving the creation response.
- Webhook endpoints must be HTTPS.
- Treat IDs as opaque strings. Do not parse X IDs as numbers.
- Timestamps are ISO 8601 UTC unless an endpoint explicitly documents a different contract.
- Cursor values are opaque.
- Retry safe reads only after `429` or temporary `5xx` responses.
- Never resubmit an ambiguous write. Verify state first.
- Start a new write attempt only when `safeToRetry` is true.
- Monitor events require an active monitor before webhook delivery can occur.
- Public reads need only an API key. Write actions and account-scoped routes need a connected X account. Without one, account-scoped routes return an `account_required` error.
- Full account REST and API MCP share account state. Guest keys remain limited to wallet-backed paid reads.

## Resources

- [Docs index](https://docs.xquik.com/llms.txt)
- [Quickstart](https://docs.xquik.com/x-api-quickstart)
- [API overview](https://docs.xquik.com/api-reference/overview)
- [Docs MCP server](https://docs.xquik.com/mcp)
- [API MCP server](https://docs.xquik.com/mcp/overview)
- [MCP tools reference](https://docs.xquik.com/mcp/tools)
- [Agent Skills index](https://xquik.com/.well-known/agent-skills/index.json)
- [Agent catalog](https://xquik.com/.well-known/agents.json)
- [OAuth instructions](https://xquik.com/auth.md)
- [Coding-agent setup](https://docs.xquik.com/mcp/coding-agents)
- [Guest wallets](https://docs.xquik.com/guides/guest-wallets)
- [Direct MPP](https://docs.xquik.com/mpp/machine-payments-protocol)
- [Error handling](https://docs.xquik.com/guides/error-handling)
- [Extraction workflow](https://docs.xquik.com/guides/extraction-workflow)
- [Webhook verification](https://docs.xquik.com/webhooks/verification)

> For additional documentation and navigation, see https://docs.xquik.com/llms.txt
