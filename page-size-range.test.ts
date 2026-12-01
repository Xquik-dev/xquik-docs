import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";
import { operations, parseOpenApi } from "./scripts/lib/openapi-schema.ts";
import type { OpenApiDocument, OpenApiParameter } from "./scripts/lib/openapi-schema.ts";

const PROJECT_ROOT = process.cwd();
const SKIPPED_DIRECTORIES: ReadonlySet<string> = new Set([".git", "changelog", "node_modules"]);
const PAGE_SIZE_LINE = /`pageSize`/u;
const RANGE = /(?<low>\d[\d,]*)`? (?:through|to) `?(?<high>\d[\d,]*)/gu;

interface RangeClaim {
  readonly line: number;
  readonly low: number;
}

function pageSizeRanges(source: string): RangeClaim[] {
  const claims: RangeClaim[] = [];
  for (const [index, text] of source.split("\n").entries()) {
    if (!PAGE_SIZE_LINE.test(text)) continue;
    for (const match of text.matchAll(RANGE)) {
      const low = match.groups?.["low"];
      if (low !== undefined) claims.push({ line: index + 1, low: Number(low.replaceAll(",", "")) });
    }
  }
  return claims;
}

function docsPages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry): string[] => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRECTORIES.has(entry.name) ? [] : docsPages(path);
    return /\.mdx?$/u.test(entry.name) ? [path] : [];
  });
}

function resolved(spec: OpenApiDocument, parameter: OpenApiParameter): OpenApiParameter {
  const name = parameter.$ref?.split("/").at(-1);
  return name === undefined ? parameter : (spec.components?.parameters?.[name] ?? parameter);
}

function minimumOf(spec: OpenApiDocument, parameter: OpenApiParameter): number | undefined {
  const name = parameter.schema?.$ref?.split("/").at(-1);
  return name === undefined ? parameter.schema?.minimum : spec.components?.schemas?.[name]?.minimum;
}

function servedMinimums(spec: OpenApiDocument): ReadonlySet<number> {
  return new Set(
    Object.values(spec.paths ?? {})
      .flatMap((item) => operations(item).flatMap(([, operation]) => operation.parameters ?? []))
      .map((parameter) => resolved(spec, parameter))
      .filter((parameter) => parameter.name === "pageSize")
      .flatMap((parameter): number[] => {
        const minimum = minimumOf(spec, parameter);
        return minimum === undefined ? [] : [minimum];
      }),
  );
}

describe("page size ranges", (): void => {
  it("reads each range a line about pageSize states", (): void => {
    expect.assertions(2);
    expect(
      pageSizeRanges(
        "Rows.\nAutomatic `pageSize` accepts `20` to `10,000`. Standard `1` through `200`.",
      ),
    ).toStrictEqual([
      { line: 2, low: 20 },
      { line: 2, low: 1 },
    ]);
    expect(pageSizeRanges("Wait 5 to 10 seconds.")).toStrictEqual([]);
  });

  it("starts each stated range where openapi.yaml does, on every page", (): void => {
    expect.assertions(2);
    const spec = parseOpenApi(readFileSync(join(PROJECT_ROOT, "openapi.yaml"), "utf8"));
    const served = servedMinimums(spec);
    const stated = docsPages(PROJECT_ROOT).flatMap((path): string[] =>
      pageSizeRanges(readFileSync(path, "utf8")).map(
        ({ line, low }): string => `${relative(PROJECT_ROOT, path)}:${line} ${low}`,
      ),
    );
    expect([...served]).toStrictEqual([1]);
    expect(
      stated.filter((claim): boolean => !served.has(Number(claim.split(" ").at(-1)))),
    ).toStrictEqual([]);
  });
});
