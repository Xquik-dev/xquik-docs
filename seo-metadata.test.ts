import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { navigationNode, type NavigationItem } from "./scripts/lib/docs-config-schema.ts";

const MIN_DESCRIPTION_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 160;
const MIN_RENDERED_TITLE_LENGTH = 50;
const MAX_RENDERED_TITLE_LENGTH = 60;
const TITLE_SUFFIX = " - Xquik";
const URL_WORDS_PER_TITLE_MATCH = 5;
const INTERNAL_LINK =
  /\]\((\/[^)\s]*|https:\/\/docs\.xquik\.com[^)\s]*)\)|href=\{?["'](\/[^"']*|https:\/\/docs\.xquik\.com[^"']*)["']|"href":\s*"(\/[^"]*)"/gu;
const SITE_DESCRIPTION =
  "Search tweets, export followers and replies, retrieve profiles and timelines, monitor accounts, post tweets, and use webhooks, SDKs & MCP. Not affiliated with X Corp.";

const docsConfigSchema = z.looseObject({
  description: z.string(),
  metadata: z.looseObject({ "og:description": z.string(), timestamp: z.boolean() }),
  navigation: navigationNode,
  search: z.looseObject({ prompt: z.string() }),
  seo: z.looseObject({ indexing: z.string() }),
  styling: z.looseObject({ latex: z.boolean() }),
});

type DocsConfig = z.infer<typeof docsConfigSchema>;

interface MetadataFinding {
  readonly file: string;
  readonly issue: string;
}

function flattenNavigationPages(item: NavigationItem): readonly string[] {
  if (typeof item === "string") {
    return [normalizePagePath(item)];
  }

  return [
    ...(item.anchors ?? []),
    ...(item.dropdowns ?? []),
    ...(item.groups ?? []),
    ...(item.pages ?? []),
    ...(item.tabs ?? []),
  ].flatMap(flattenNavigationPages);
}

function normalizePagePath(page: string): string {
  return page
    .replace(/^\/+/u, "")
    .replace(/\.mdx?$/u, "")
    .replace(/#.*$/u, "");
}

function frontmatter(source: string): string | undefined {
  return /^---\n([\s\S]*?)\n---/u.exec(source)?.[1];
}

function frontmatterValue(metadata: string, key: string): string | undefined {
  const match = new RegExp(`^${key}:\\s*(?:"([^"]*)"|'([^']*)'|(.+))$`, "mu").exec(metadata);
  return match?.[1] ?? match?.[2] ?? match?.[3]?.trim();
}

function words(text: string): readonly string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter(Boolean);
}

function urlWordsInTitle(page: string, renderedTitle: string): readonly string[] {
  const titleWords = new Set(words(renderedTitle));
  return words(page).filter((word): boolean => titleWords.has(word));
}

function trackedFiles(...patterns: readonly string[]): readonly string[] {
  return execFileSync("git", ["ls-files", "--", ...patterns], { encoding: "utf8" })
    .trim()
    .split("\n");
}

function linkedPaths(source: string): readonly string[] {
  const markup = source.replace(/```[\s\S]*?```/gu, "").replace(/`[^`\n]*`/gu, "");
  return [...markup.matchAll(INTERNAL_LINK)].map((match): string => {
    const url = match[1] ?? match[2] ?? match[3] ?? "";
    const path = url.replace(/^https:\/\/docs\.xquik\.com(?=[/?#]|$)/u, "");
    return path.split(/[#?]/u)[0] || "/";
  });
}

function loadDocsConfig(): DocsConfig {
  return docsConfigSchema.parse(JSON.parse(readFileSync("docs.json", "utf8")));
}

function navigationPages(): readonly string[] {
  return [...new Set(flattenNavigationPages(loadDocsConfig().navigation))];
}

function collectMetadataFindings(): readonly MetadataFinding[] {
  const findings: MetadataFinding[] = [];
  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();

  for (const page of navigationPages()) {
    const file = `${page}.mdx`;
    const metadata = frontmatter(readFileSync(file, "utf8"));
    if (metadata === undefined) {
      findings.push({ file, issue: "Missing frontmatter." });
      continue;
    }

    const title = frontmatterValue(metadata, "title");
    if (title === undefined || title.trim() === "") {
      findings.push({ file, issue: "Missing title." });
    } else {
      const renderedTitle = `${title}${TITLE_SUFFIX}`;
      if (renderedTitle.length < MIN_RENDERED_TITLE_LENGTH) {
        findings.push({
          file,
          issue: `Rendered title is ${renderedTitle.length} characters; minimum is ${MIN_RENDERED_TITLE_LENGTH}.`,
        });
      }

      const encodedTitle = Bun.escapeHTML(renderedTitle);
      if (encodedTitle.length > MAX_RENDERED_TITLE_LENGTH) {
        findings.push({
          file,
          issue: `Encoded title has ${encodedTitle.length} characters. The limit is ${MAX_RENDERED_TITLE_LENGTH}.`,
        });
      }

      const urlWords = words(page).length;
      const matched = urlWordsInTitle(page, renderedTitle).length;
      if (matched * URL_WORDS_PER_TITLE_MATCH < urlWords) {
        findings.push({
          file,
          issue: `Title holds ${matched} of ${urlWords} URL words; it needs 1 in ${URL_WORDS_PER_TITLE_MATCH}.`,
        });
      }

      const duplicateFile = titles.get(renderedTitle);
      if (duplicateFile === undefined) {
        titles.set(renderedTitle, file);
      } else {
        findings.push({
          file,
          issue: `Rendered title duplicates ${duplicateFile}.`,
        });
      }
    }

    const description = frontmatterValue(metadata, "description");
    if (description === undefined || description.trim() === "") {
      findings.push({ file, issue: "Missing description." });
      continue;
    }

    if (description.length < MIN_DESCRIPTION_LENGTH) {
      findings.push({
        file,
        issue: `Description is ${description.length} characters; minimum is ${MIN_DESCRIPTION_LENGTH}.`,
      });
    }

    const encodedDescription = Bun.escapeHTML(description);
    if (encodedDescription.length > MAX_DESCRIPTION_LENGTH) {
      findings.push({
        file,
        issue: `Encoded description has ${encodedDescription.length} characters. The limit is ${MAX_DESCRIPTION_LENGTH}.`,
      });
    }

    const duplicateFile = descriptions.get(description);
    if (duplicateFile === undefined) {
      descriptions.set(description, file);
    } else {
      findings.push({
        file,
        issue: `Description duplicates ${duplicateFile}.`,
      });
    }
  }

  return findings;
}

describe("SEO metadata", (): void => {
  it("keeps site discovery metadata specific and intentionally indexed", (): void => {
    expect.assertions(1);

    const config = loadDocsConfig();
    expect({
      description: config.description,
      indexing: config.seo.indexing,
      latex: config.styling.latex,
      openGraphDescription: config.metadata["og:description"],
      searchPrompt: config.search.prompt,
    }).toStrictEqual({
      description: SITE_DESCRIPTION,
      indexing: "all",
      latex: false,
      openGraphDescription: SITE_DESCRIPTION,
      searchPrompt: "Search docs",
    });
  });

  it("links every internal URL straight to a page or file", (): void => {
    expect.assertions(1);

    const targets = new Set([
      ...navigationPages().map((page): string => `/${page}`),
      ...trackedFiles()
        .filter((file): boolean => !/\.(?:mdx?|ts)$/u.test(file))
        .map((file): string => `/${file}`),
    ]);
    const findings = ["docs.json", ...trackedFiles("*.mdx")].flatMap((file): readonly string[] =>
      linkedPaths(readFileSync(file, "utf8"))
        .filter((path): boolean => !targets.has(path))
        .map((path): string => `${file} links ${path}, which redirects or fails.`),
    );

    expect(findings).toStrictEqual([]);
  });

  it("keeps a link to a longer host than docs.xquik.com outside the docs", (): void => {
    expect.assertions(1);

    expect(
      linkedPaths(
        "[a](https://docs.xquik.com.example.test/quickstart) [b](https://docs.xquik.com/quickstart#auth) [c](https://docs.xquik.com) [d](/api?x=1)",
      ),
    ).toStrictEqual(["https://docs.xquik.com.example.test/quickstart", "/quickstart", "/", "/api"]);
  });

  it("disables timezone-sensitive page timestamps", (): void => {
    expect.assertions(1);

    expect(loadDocsConfig().metadata.timestamp).toBe(false);
  });

  it("keeps every navigation page title and description usable for search previews", (): void => {
    expect.assertions(1);

    expect(collectMetadataFindings()).toStrictEqual([]);
  });

  it.each([
    ["api-reference/overview.mdx", "Xquik X (Twitter) API docs"],
    ["sdks/python.mdx", "X (Twitter) API for Python"],
    ["sdks/typescript.mdx", "TypeScript X (Twitter) API SDK"],
    ["sdks/go.mdx", "Golang X (Twitter) API SDK"],
    ["sdks/ruby.mdx", "Ruby X (Twitter) API SDK"],
    ["sdks/csharp-x-api-sdk.mdx", "Twitter API C# SDK"],
    ["sdks/java.mdx", "Twitter API Java SDK"],
    ["sdks/kotlin.mdx", "Kotlin X (Twitter) API SDK"],
    ["sdks/php.mdx", "PHP X (Twitter) API SDK"],
    ["sdks/cli.mdx", "Twitter CLI & X CLI"],
    ["mcp/overview.mdx", "Twitter MCP server & X MCP server"],
    ["guides/billing.mdx", "X (Twitter) API pricing"],
    ["x-api-quickstart.mdx", "Twitter API quickstart"],
  ])("opens the title of %s with the searched phrase", (file, phrase): void => {
    expect.assertions(1);

    const metadata = frontmatter(readFileSync(file, "utf8")) ?? "";
    expect(frontmatterValue(metadata, "title")?.slice(0, phrase.length)).toBe(phrase);
  });

  it("keeps the Go SDK navigation link descriptive", (): void => {
    expect.assertions(1);

    expect(readFileSync("sdks/go.mdx", "utf8")).toContain('sidebarTitle: "Go SDK"');
  });
});
