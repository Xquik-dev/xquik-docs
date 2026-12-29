import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const EXCLUDED_ROUTES = [
  "POST /api/v1/webhooks",
  "POST /api/v1/webhooks/telegram",
  "PATCH /api/v1/webhooks/{id}",
] as const;

const MCP_BOUNDARY_PAGES = [
  "mcp/execute-monitor-examples.mdx",
  "mcp/overview.mdx",
  "mcp/tools.mdx",
  "mcp/agent-handoff.mdx",
  "guides/twitter-mcp-inspector-streamable-http-rust.mdx",
  "guides/composio-migration.mdx",
  "skill.md",
] as const;

const WEBHOOK_REFERENCE_EXCLUSIONS = [
  ["api-reference/webhooks/create.mdx", "POST /api/v1/webhooks"],
  ["api-reference/webhooks/update.mdx", "PATCH /api/v1/webhooks/{id}"],
  ["api-reference/webhooks/telegram.mdx", "POST /api/v1/webhooks/telegram"],
] as const;

function read(path: string): string {
  return readFileSync(path, "utf8");
}

describe("MCP webhook destination boundary", (): void => {
  it.each(MCP_BOUNDARY_PAGES)(
    "lists all 3 excluded webhook destination routes in %s",
    (file): void => {
      expect.assertions(EXCLUDED_ROUTES.length);

      const content = read(file);
      for (const route of EXCLUDED_ROUTES) {
        expect(content).toContain(route);
      }
    },
  );

  it("documents HTTP 400 route rejections and monitor PATCH in MCP docs", (): void => {
    expect.assertions(5);

    const monitorExamples = read("mcp/execute-monitor-examples.mdx");
    const tools = read("mcp/tools.mdx");

    expect(monitorExamples).toContain("`GET /webhooks/{id}/deliveries` & `PATCH /monitors/{id}`");
    expect(monitorExamples).toContain('`400` `"is not allowed"` message');
    expect(tools).toContain('`400` `"is not allowed"` message');
    expect(monitorExamples).not.toContain("route_not_allowed");
    expect(tools).not.toContain("route_not_allowed");
  });

  it.each(WEBHOOK_REFERENCE_EXCLUSIONS)("states that MCP excludes %s (%s)", (file, route): void => {
    expect.assertions(3);

    const content = read(file);
    expect(content).toContain(route);
    expect(content).toMatch(/MCP (?:also )?excludes/u);
    expect(content).toContain("https://dashboard.xquik.com/en/monitors/webhooks");
  });

  it("directs webhook URL and event-type edits to direct REST in update docs", (): void => {
    expect.assertions(3);

    const updateDoc = read("api-reference/webhooks/update.mdx");
    expect(updateDoc).toContain(
      "Call this route directly over REST to update a webhook URL or event types.",
    );
    expect(updateDoc).not.toContain("Update webhooks in the [webhooks dashboard]");
    expect(updateDoc).not.toContain("Manage webhook destinations in the [webhooks dashboard]");
  });
});
