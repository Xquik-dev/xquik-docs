import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  docsRedirect,
  navigationNode,
  type NavigationNode,
} from "./scripts/lib/docs-config-schema.ts";

const docsConfigSchema = z.looseObject({
  api: z.looseObject({
    examples: z.looseObject({ languages: z.array(z.string()).optional() }).optional(),
    mdx: z
      .looseObject({
        auth: z
          .looseObject({ method: z.string().optional(), name: z.string().optional() })
          .optional(),
        server: z.string().optional(),
      })
      .optional(),
  }),
  banner: z.looseObject({ content: z.string().optional() }).optional(),
  navbar: z.looseObject({
    links: z.array(z.looseObject({ href: z.string(), label: z.string() })),
    primary: z.looseObject({ href: z.string() }),
  }),
  navigation: navigationNode,
  redirects: z.array(docsRedirect),
});

type DocsConfig = z.infer<typeof docsConfigSchema>;

const MAIN_SITE_PAGE = /^https:\/\/xquik\.com\/en\/[a-z0-9/-]+$/u;
const RETIRED_COMPARISON_PAGES = [
  "chirrapp",
  "antwork",
  "audiense",
  "black-magic",
  "make",
  "meltwater",
  "n8n",
  "outstand",
  "pipedream",
  "post-bridge",
  "postwise",
  "pulsar",
  "social-fetch",
  "sprinklr",
  "talkwalker",
  "taplio",
  "trypost",
  "tweetstream",
  "twitterapis",
  "zapier",
] as const;

const PRIORITY_API_ROUTES = [
  "/api-reference/account/subscription-checkout",
  "/api-reference/draws/twitter-giveaway-history",
  "/api-reference/extractions/twitter-scraping-cost-estimator",
  "/api-reference/extractions/twitter-scraping-job-history",
  "/api-reference/monitors/delete-twitter-account-monitor",
  "/api-reference/monitors/twitter-account-monitor-status",
  "/api-reference/x/community-info",
  "/api-reference/x/community-members",
  "/api-reference/x/community-moderators",
  "/api-reference/x/community-search",
  "/api-reference/x/community-tweets",
  "/api-reference/x/following",
  "/api-reference/x/retweeters",
] as const;

const HOME_HUB_ROUTES = [
  "/x-api-quickstart",
  "/webhooks/overview",
  "/mcp/tools",
  "/sdks",
  "/sdks/typescript",
  "/sdks/python",
  "/sdks/go",
  "/sdks/java",
  "/sdks/kotlin",
  "/sdks/csharp-x-api-sdk",
  "/sdks/ruby",
  "/sdks/php",
  "/sdks/cli",
  "/sdks/terraform",
] as const;

const ACCOUNT_GROUPS = [
  "API keys",
  "Account",
  "Activity",
  "Credits",
  "Guest wallets",
  "Support",
  "X accounts",
] as const;

function docsConfig(): DocsConfig {
  return docsConfigSchema.parse(JSON.parse(readFileSync("docs.json", "utf8")));
}

function findTab(config: DocsConfig, tabName: string): NavigationNode {
  const tab = (config.navigation.tabs ?? []).find((item): boolean => item.tab === tabName);

  if (tab === undefined) {
    throw new Error(`Missing navigation tab: ${tabName}`);
  }

  return tab;
}

function groupNames(tabName: string): string[] {
  return (findTab(docsConfig(), tabName).groups ?? []).map(
    (group): string => group.group ?? "(unnamed)",
  );
}

describe("navigation default state", (): void => {
  it("sets Outfit from a font file the docs serve, with no external font request", (): void => {
    expect.assertions(2);

    expect(docsConfig().fonts).toStrictEqual({
      family: "Outfit",
      source: "/fonts/outfit-latin.woff2",
      format: "woff2",
    });
    expect(existsSync("fonts/outfit-latin.woff2")).toBe(true);
  });

  it("links the navbar directly to login and signup", (): void => {
    expect.assertions(2);

    const { navbar } = docsConfig();
    expect(navbar.links).toContainEqual(
      expect.objectContaining({ label: "Dashboard", href: "https://dashboard.xquik.com/en/login" }),
    );
    expect(navbar.primary.href).toBe("https://dashboard.xquik.com/en/signup");
  });

  it("keeps the sticky affiliation banner concise", (): void => {
    expect.assertions(2);

    const bannerContent = docsConfig().banner?.content;

    expect(bannerContent).toBe("**Xquik is not affiliated with or endorsed by X\u00a0Corp.**");
    expect(bannerContent).not.toContain("trademarks of X Corp.");
  });

  it("shows every API page in the sidebar without a dropdown", (): void => {
    expect.assertions(2);

    const apiTab = findTab(docsConfig(), "API reference");
    const emptyGroups = (apiTab.groups ?? [])
      .filter((group): boolean => (group.pages ?? []).length === 0)
      .map((group): string => group.group ?? "(unnamed)");

    expect(apiTab.dropdowns).toBeUndefined();
    expect(emptyGroups).toStrictEqual([]);
  });

  it("lists what Xquik reads and writes before account management", (): void => {
    expect.assertions(3);

    const groups = groupNames("API reference");

    expect(groups.slice(0, 2)).toStrictEqual(["Overview", "Tweets"]);
    expect(groups.indexOf("X write")).toBeLessThan(groups.indexOf("Monitors"));
    expect(groups.slice(-ACCOUNT_GROUPS.length).sort()).toStrictEqual([...ACCOUNT_GROUPS]);
  });

  it("opens the tweets group with search and its filters", (): void => {
    expect.assertions(1);

    const tweets = (findTab(docsConfig(), "API reference").groups ?? []).find(
      (group): boolean => group.group === "Tweets",
    );

    expect((tweets?.pages ?? []).slice(0, 2)).toStrictEqual([
      "api-reference/x/search-tweets",
      "api-reference/x/tweet-filters",
    ]);
  });

  it("opens the guides with getting started, the MCP server and webhooks", (): void => {
    expect.assertions(1);

    expect(groupNames("Guides").slice(0, 3)).toStrictEqual([
      "Getting started",
      "MCP server",
      "Webhooks",
    ]);
  });

  it("keeps MDX API snippets pointed at the public API origin", (): void => {
    expect.assertions(4);

    const config = docsConfig();

    expect(config.api.mdx?.server).toBe("https://xquik.com/api/v1");
    expect(config.api.mdx?.auth?.method).toBe("key");
    expect(config.api.mdx?.auth?.name).toBe("x-api-key");
    expect(config.api.examples?.languages).toStrictEqual(["curl", "python", "javascript", "go"]);
  });

  it("links priority API tasks directly from the API overview", (): void => {
    expect.assertions(1);

    const overview = readFileSync("api-reference/overview.mdx", "utf8");
    const missingRoutes = PRIORITY_API_ROUTES.filter(
      (route): boolean => !overview.includes(`href="${route}"`),
    );

    expect(missingRoutes).toStrictEqual([]);
  });

  it("keeps exact redirects from normalizing into self-redirects", (): void => {
    expect.assertions(1);

    const selfRedirects = docsConfig().redirects.filter((redirect): boolean => {
      if (redirect.source.includes(":") || redirect.source.includes("*")) {
        return false;
      }

      const normalizedSource = redirect.source.replace(/\/+$/, "") || "/";
      const normalizedDestination = redirect.destination.replace(/\/+$/, "") || "/";

      return normalizedSource === normalizedDestination;
    });

    expect(selfRedirects).toStrictEqual([]);
  });

  it("serves the root as the cached home page, not an uncached redirect", (): void => {
    expect.assertions(2);

    expect(
      docsConfig().redirects.filter(({ source }): boolean => source.replace(/\/+$/, "") === ""),
    ).toStrictEqual([]);
    expect(existsSync("index.mdx")).toBe(true);
  });

  it("redirects historical Bing crawl paths to canonical pages", (): void => {
    expect.assertions(2);

    expect(docsConfig().redirects).toContainEqual({
      source: "/overview",
      destination: "/api-reference/overview",
    });
    expect(docsConfig().redirects).toContainEqual({
      source: "/agents",
      destination: "/mcp/agent-handoff",
    });
  });

  it("sends each retired comparison page to a live page in 1 hop", (): void => {
    expect.assertions(2);

    const { redirects } = docsConfig();
    const sources = new Set(redirects.map(({ source }): string => source));
    expect(
      RETIRED_COMPARISON_PAGES.filter((slug): boolean => !sources.has(`/alternatives/${slug}`)),
    ).toStrictEqual([]);
    const findings = redirects
      .filter(({ source }): boolean => /^\/alternatives\/[a-z0-9-]+$/u.test(source))
      .flatMap(({ source, destination }): readonly string[] => [
        ...(existsSync(`${source.slice(1)}.mdx`) ? [`${source} still has a page`] : []),
        ...(MAIN_SITE_PAGE.test(destination) || existsSync(`${destination.slice(1)}.mdx`)
          ? []
          : [`${source} lands on a missing page`]),
        ...(sources.has(destination) ? [`${source} lands on another redirect`] : []),
      ]);

    expect(findings).toStrictEqual([]);
  });

  it("links high-value hub pages directly from the docs home page", (): void => {
    expect.assertions(1);

    const home = readFileSync("index.mdx", "utf8");
    const missingRoutes = HOME_HUB_ROUTES.filter(
      (route): boolean => !home.includes(`](${route})`) && !home.includes(`href="${route}"`),
    );

    expect(missingRoutes).toStrictEqual([]);
  });

  it("preserves precise SEO routes and their historical redirects", (): void => {
    expect.assertions(5);

    const home = readFileSync("index.mdx", "utf8");
    expect(home).not.toMatch(/^canonical:/mu);
    expect(home).not.toMatch(/^noindex:/mu);
    expect(docsConfig().redirects).toContainEqual({
      source: "/alternatives",
      destination: "/twitter-api-alternatives",
    });
    expect(docsConfig().redirects).toContainEqual({
      source: "/api-reference/x/get-user",
      destination: "/api-reference/x/twitter-profile-lookup",
    });
    expect(docsConfig().redirects).toContainEqual({
      source: "/guides/webhook-testing",
      destination: "/guides/twitter-webhook-testing",
    });
  });
});
