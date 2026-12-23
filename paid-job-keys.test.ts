import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const PROJECT_ROOT = process.cwd();
const SKIPPED_DIRECTORIES: ReadonlySet<string> = new Set([".git", "node_modules"]);
const CODE_BLOCK =
  /^(?<indent>[ \t]*)(?<fence>`{3,})(?<language>[\w+-]+)[^\n]*\n(?<code>.*?)^\k<indent>\k<fence>[ \t]*$/gmsu;
const UNRUNNABLE_LANGUAGES: ReadonlySet<string> = new Set(["http", "json", "text", "mermaid"]);
const SDK_START =
  /\b(?:extractions|draws)(?:\(\))?\s*\.run\(|x-twitter-scraper (?:extractions|draws) run\b/iu;
const REST_START = /\/(?:extractions|draws)(?:["'`]|\s*\\?$)/u;
const REST_POST = /\bPOST\b|\bpost\(|MethodPost/u;
const LINES_BEFORE_PATH = 4;
const LINES_AFTER_PATH = 14;
const HOSTED_MCP = /\bxquik\.request\(/u;
const SENDS_KEY = /idempotency[-_]?key/iu;
const NAMES_KEY_FILE =
  /key_?(?:file|path)|(?:idem|state)_?(?:file|path|key)|_?kf\b|\.key\b|\.idempotency-key\b|key\.txt|orCreate\w*Key|cpPath/iu;
const WRITES_FILE =
  /write_?file|write_text|writeLines|write_?string|WriteAllText|write_0600|os\.open\(|os\.fdopen|fs::write|File\.write|kv\.put\(|> "\$1"|(?<!2)> ?"?\$?\{?[\w.-]*(?:key|kf|file|path)/iu;
const GIVEN_KEY =
  /\bidempotencyKey:? string\b|\b(?:idempotency|job)_key(?:: str\b|\)$)|uuid5\(|Idempotency-Key"?: "?[a-z][a-z\d-]*"/mu;
const DELETES_KEY =
  /\bunlink(?:Sync)?\(|\brm(?:Sync)?\((?:key|kf|state)|\brm -f\b[^\n]*(?:key|kf|idem|state)|kv\.delete\(idem|File\.Delete\(/iu;
const REFUSED = /\b4\d\d\b|< ?500|-lt 500|HTTP 4|ext_rc/u;
const COMPLETED = /(?<![!=])={1,3} ?"completed"|[{(,[] ?"completed"|^\s*completed\)/u;
const JOB_ENDED = /fail|cancel|\.terminal\b|"terminal"|TERM|\*\)|!==? ?"completed"/u;
const READS_RESULT =
  /(?<!export_url.*)\/export\b|export_?results\(|\/extractions\/[^"'`]*\?\$\{params/iu;

const PAGES_TO_FIX: Readonly<Record<string, number>> = {
  "alternatives/beautifulsoup.mdx": 1,
  "alternatives/crawl4ai.mdx": 1,
  "alternatives/followeraudit.mdx": 1,
  "alternatives/hopper-hq.mdx": 1,
  "alternatives/livecounts.mdx": 1,
  "alternatives/octoparse.mdx": 3,
  "alternatives/postquickai.mdx": 1,
  "alternatives/savetwt.mdx": 3,
  "alternatives/shadowban-yuzurisa.mdx": 3,
  "alternatives/snscrape.mdx": 3,
  "alternatives/socialdog.mdx": 3,
  "alternatives/trackmyhashtag.mdx": 1,
  "alternatives/tweeload.mdx": 1,
  "alternatives/twexport.mdx": 3,
  "alternatives/twillot.mdx": 1,
  "alternatives/twitterdown.mdx": 2,
  "alternatives/x2twitter.mdx": 3,
  "alternatives/xholic.mdx": 1,
  "api-reference/draws/create.mdx": 4,
  "guides/ai-agents-xquik-rest-api-vs-apify-actors-vs-mcp.mdx": 2,
  "guides/cloudflare-edge-typescript-sdk-twitter-analytics-exporter.mdx": 1,
  "guides/fastest-twitter-search-api-benchmark.mdx": 1,
  "guides/migrate-ntscraper-nitter-python-scrapers-to-xquik.mdx": 1,
  "guides/migrate-rapidapi-apify-monthly-twitter-plans-to-xquik.mdx": 2,
  "guides/migrate-twitterapi-io-nodejs-typescript.mdx": 1,
  "guides/migrate-twitterapi-io-python-sdk.mdx": 1,
  "guides/read-twitter-replies-without-account.mdx": 1,
  "guides/see-twitter-likes.mdx": 3,
  "guides/see-who-liked-my-tweet.mdx": 1,
  "guides/see-who-retweeted-a-tweet.mdx": 1,
  "guides/twitter-account-migration-following-transfer-api.mdx": 1,
  "guides/twitter-activepieces-windmill-workflows.mdx": 1,
  "guides/twitter-ads-attribution-twclid-api.mdx": 1,
  "guides/twitter-api-android-tutorial.mdx": 1,
  "guides/twitter-api-google-gemini-tutorial.mdx": 1,
  "guides/twitter-api-nextjs-react-tutorial.mdx": 1,
  "guides/twitter-api-r-tutorial.mdx": 1,
  "guides/twitter-cloud-run-azure-deno-webhooks-api.mdx": 1,
  "guides/twitter-competitor-tracking-api.mdx": 1,
  "guides/twitter-compliance-ediscovery-archive-api.mdx": 3,
  "guides/twitter-crm-postgres-autodm-automation.mdx": 1,
  "guides/twitter-elasticsearch-opensearch-search-pipeline.mdx": 1,
  "guides/twitter-excel-power-query-office-scripts-api.mdx": 2,
  "guides/twitter-extraction-jobs-api.mdx": 2,
  "guides/twitter-first-tweet-oldest-tweets-api.mdx": 1,
  "guides/twitter-followers-following-api.mdx": 1,
  "guides/twitter-geolocation-places-search-api.mdx": 1,
  "guides/twitter-image-video-search-analysis-api.mdx": 1,
  "guides/twitter-interaction-circle-graph-api.mdx": 2,
  "guides/twitter-lead-generation-enrichment-api.mdx": 1,
  "guides/twitter-media-viewer.mdx": 1,
  "guides/twitter-mentions-replies-api.mdx": 3,
  "guides/twitter-neo4j-graph-database-cypher-analytics.mdx": 1,
  "guides/twitter-polars-jupyter-parquet-tutorial.mdx": 1,
  "guides/twitter-polls-pinned-tweets-api.mdx": 2,
  "guides/twitter-power-bi-looker-studio-tableau-api.mdx": 3,
  "guides/twitter-profile-lookup-api.mdx": 1,
  "guides/twitter-scrapy-crawler-tutorial.mdx": 1,
  "guides/twitter-sensitive-media-brand-safety-api.mdx": 1,
  "guides/twitter-serverless-webhooks-cloudflare-aws-lambda.mdx": 1,
  "guides/twitter-streamlit-analytics-dashboard-tutorial.mdx": 1,
  "guides/twitter-twimg-media-cdn-specs-api.mdx": 1,
  "guides/twitter-user-insights-provenance-api.mdx": 1,
  "guides/twitter-verified-followers-affiliates-graph-api.mdx": 3,
  "guides/x-api-typescript-job-types.mdx": 2,
  "guides/x-api-typescript-request-types.mdx": 1,
  "guides/x-articles-translation-api.mdx": 1,
  "sdks/cli.mdx": 2,
  "sdks/csharp-follower-export.mdx": 1,
  "sdks/csharp-x-api-sdk.mdx": 1,
  "sdks/go-follower-export.mdx": 1,
  "sdks/go.mdx": 1,
  "sdks/java-follower-export.mdx": 1,
  "sdks/java.mdx": 1,
  "sdks/kotlin-follower-export.mdx": 1,
  "sdks/kotlin.mdx": 1,
  "sdks/python-follower-export.mdx": 1,
  "sdks/ruby-follower-export.mdx": 1,
  "sdks/ruby.mdx": 1,
};

type Fault = "deletes the key too early" | "saves no key";

interface Sample {
  readonly code: string;
  readonly line: number;
}

function docsPages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry): string[] => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRECTORIES.has(entry.name) ? [] : docsPages(path);
    return /\.mdx?$/u.test(entry.name) ? [path] : [];
  });
}

function samples(source: string): Sample[] {
  return [...source.matchAll(CODE_BLOCK)].flatMap(({ groups, index }): Sample[] => {
    if (groups === undefined || UNRUNNABLE_LANGUAGES.has(groups["language"] ?? "")) return [];
    return [{ code: groups["code"] ?? "", line: source.slice(0, index).split("\n").length }];
  });
}

function startsPaidJob(code: string): boolean {
  if (HOSTED_MCP.test(code)) return false;
  if (SDK_START.test(code)) return true;
  const lines = code.split("\n");
  return lines.some(
    (line, index): boolean =>
      REST_START.test(line) &&
      REST_POST.test(
        lines.slice(Math.max(0, index - LINES_BEFORE_PATH), index + LINES_AFTER_PATH).join("\n"),
      ),
  );
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function conditionOf(lines: readonly string[], index: number): string {
  const line = lines[index] ?? "";
  const start = lines.findLastIndex(
    (earlier, at): boolean =>
      at < index &&
      earlier.trim() !== "" &&
      indentOf(earlier) < indentOf(line) &&
      !/^\s*(?:\)|try)/u.test(earlier),
  );
  const header = lines.slice(Math.max(0, start), index).filter((earlier) => earlier.trim() !== "");
  const end = header.findIndex((earlier): boolean => /(?:[{:]|then|\))$/u.test(earlier));
  return start === -1 ? line : [...header.slice(0, end + 1), line].join("\n");
}

function deletesKeyTooEarly(code: string): boolean {
  const lines = code.split("\n");
  return lines.some((line, index): boolean => {
    if (!DELETES_KEY.test(line)) return false;
    const condition = conditionOf(lines, index);
    if (REFUSED.test(condition) && !/terminal|TERM/u.test(condition)) return true;
    if (JOB_ENDED.test(condition) && !COMPLETED.test(condition)) return false;
    return lines.slice(index + 1).some((later): boolean => READS_RESULT.test(later));
  });
}

function faultOf(code: string): Fault | undefined {
  if (!startsPaidJob(code)) return undefined;
  const saved = NAMES_KEY_FILE.test(code) && WRITES_FILE.test(code);
  if (!SENDS_KEY.test(code) || !(saved || GIVEN_KEY.test(code))) return "saves no key";
  return deletesKeyTooEarly(code) ? "deletes the key too early" : undefined;
}

function faultsByPage(): Map<string, readonly string[]> {
  return new Map(
    docsPages(PROJECT_ROOT).flatMap((path): (readonly [string, readonly string[]])[] => {
      const faults = samples(readFileSync(path, "utf8")).flatMap(({ code, line }): string[] => {
        const fault = faultOf(code);
        return fault === undefined ? [] : [`line ${String(line)} ${fault}`];
      });
      return faults.length === 0 ? [] : [[relative(PROJECT_ROOT, path), faults]];
    }),
  );
}

const CREATE = 'requests.post(f"{base}/extractions", headers={"Idempotency-Key": key}, json=body)';
const SAVE = 'key_file = Path("export.key")\nkey_file.write_text(key)';
const EXPORT = 'requests.get(f"{base}/extractions/{job_id}/export")';
const DELETE = "key_file.unlink()";

const CASES: readonly (readonly [string, string, Fault | undefined])[] = [
  ["a new key on every run", `key = str(uuid4())\n${CREATE}`, "saves no key"],
  ["no key", 'client.extractions.run(tool_type="reply_extractor")', "saves no key"],
  ["a draw without a key", 'curl -X POST "$BASE/draws" \\\n  -d "$BODY"', "saves no key"],
  ["a saved key", `${SAVE}\n${CREATE}\n${EXPORT}\n${DELETE}`, undefined],
  ["a key the caller saves", `def start(idempotency_key: str):\n    ${CREATE}`, undefined],
  [
    "a key deleted after a refusal",
    `${SAVE}\n${CREATE}\nif res.status_code in (400, 402):\n    ${DELETE}`,
    "deletes the key too early",
  ],
  [
    "a key deleted before the export",
    `${SAVE}\n${CREATE}\n${DELETE}\n${EXPORT}`,
    "deletes the key too early",
  ],
  [
    "a key deleted after a failed job",
    `${SAVE}\n${CREATE}\nif status == "failed":\n    ${DELETE}\n${EXPORT}\n${DELETE}`,
    undefined,
  ],
  ["an estimate", 'requests.post(f"{base}/extractions/estimate", json=body)', undefined],
  [
    "hosted MCP, which adds the key",
    'xquik.request({ method: "POST", path: "/api/v1/extractions" })',
    undefined,
  ],
];

describe("samples that start a paid job", (): void => {
  it.each(CASES)("judges %s", (_name, code, fault): void => {
    expect(faultOf(code)).toBe(fault);
  });

  it("save the key first and keep it until the end of the job is known", (): void => {
    const unsafe = [...faultsByPage()]
      .filter(([page, faults]): boolean => faults.length > (PAGES_TO_FIX[page] ?? 0))
      .map(([page, faults]): string => `${page} ${faults.join(", ")}`);
    expect(unsafe).toStrictEqual([]);
  });
});
