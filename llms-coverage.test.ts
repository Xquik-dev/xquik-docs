import { readFileSync } from "node:fs";

import { DEFAULT_THRESHOLDS } from "afdocs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { navigationNode, type NavigationItem } from "./scripts/lib/docs-config-schema.ts";

const DOCS_ORIGIN = "https://docs.xquik.com";
const MARKDOWN_LINK_PATTERN = /\[[^\]]+\]\((?:https:\/\/docs\.xquik\.com)?\/([^\s)]*)\)/gu;

const docsConfigSchema = z.looseObject({ navigation: navigationNode });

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
  const normalizedPage = page
    .replace(/^\/+/u, "")
    .replace(/\.mdx?$/u, "")
    .replace(/#.*$/u, "");

  return normalizedPage === "index" ? "" : normalizedPage;
}

function documentedLlmsPages(source: string): ReadonlySet<string> {
  return new Set(
    [...source.matchAll(MARKDOWN_LINK_PATTERN)].map((match): string =>
      normalizePagePath(match[1] ?? ""),
    ),
  );
}

describe("llms.txt coverage", (): void => {
  it("lists every docs.json navigation page as a markdown link", (): void => {
    expect.assertions(2);

    const docsConfig = docsConfigSchema.parse(JSON.parse(readFileSync("docs.json", "utf8")));
    const expectedPages = flattenNavigationPages(docsConfig.navigation);
    const llms = readFileSync("llms.txt", "utf8");
    const actualPages = documentedLlmsPages(llms);
    const missingPages = expectedPages
      .filter((page): boolean => !actualPages.has(page))
      .map((page): string => `${DOCS_ORIGIN}/${page}`);
    const sectionContent = llms
      .slice(llms.indexOf("\n## "))
      .split("\n")
      .filter((line): boolean => line !== "" && !line.startsWith("## "));

    expect(missingPages).toStrictEqual([]);
    expect(sectionContent.every((line): boolean => /^- \[[^\]]+\]\([^)]+\)$/u.test(line))).toBe(
      true,
    );
  });

  it("stays within the agent llms.txt character limit", (): void => {
    expect.assertions(1);

    const llms = readFileSync("llms.txt", "utf8");

    expect(llms.length).toBeLessThanOrEqual(DEFAULT_THRESHOLDS.pass);
  });
});
