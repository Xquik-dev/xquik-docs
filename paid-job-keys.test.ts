import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const PROJECT_ROOT = process.cwd();
const SKIPPED_DIRECTORIES: ReadonlySet<string> = new Set([".git", "node_modules"]);
const CODE_BLOCK =
  /^(?<indent>[ \t]*)(?<fence>`{3,})(?<language>[\w+-]+)[^\n]*\n(?<code>.*?)^\k<indent>\k<fence>[ \t]*$/gmsu;
const UNRUNNABLE_LANGUAGES: ReadonlySet<string> = new Set(["http", "json", "text", "mermaid"]);
const SHELL_LANGUAGES: ReadonlySet<string> = new Set(["bash", "diff", "sh", "shell", "zsh"]);
const CALLS_UUIDGEN = /\buuidgen\b/u;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const UUID_FALLBACK =
  /\/proc\/sys\/kernel\/random\/uuid|\bpython3?\b[^\n]*uuid4|\bnode\b[^\n]*randomUUID/u;
const GUEST_WALLET_WRITE = /\/guest-wallets(?:\/topups)?\b/u;
const UUID_GENERATOR_LINE =
  /\buuidgen\b|\/proc\/sys\/kernel\/random\/uuid|\buuid4\b|\brandomUUID\b|\bopenssl\s+rand\b/u;
const CONDITION_LINE = /^\s*(?:el)?if\b/u;
const MAX_UNWRAP_PASSES = 6;
const HAS_UUIDGEN = spawnSync("sh", ["-c", "command -v uuidgen"]).status === 0;
const SDK_START =
  /\b(?:extractions|draws)(?:\(\))?\s*\.run\(|x-twitter-scraper (?:extractions|draws) run\b/iu;
const REST_START = /\/(?:extractions|draws)(?:["'`]|\s*\\?$)/u;
const REST_POST = /\bPOST\b|\bpost\(|MethodPost/u;
const LINES_BEFORE_PATH = 4;
const LINES_AFTER_PATH = 14;
const HOSTED_MCP = /\bxquik\.request\(/u;
const SENDS_KEY = /idempotency[-_]?key/iu;
const NAMES_KEY_FILE =
  /key_?(?:file|path)|(?:idem|state)_?(?:file|path|key)|_?kf\b|\.key\b|\.idempotency-key\b|key\.txt|orCreate\w*Key|cpPath|checkpoint_?(?:key|path)|x_sync_checkpoints|wmill\.getState\(/iu;
const WRITES_FILE =
  /write_?file|write_text|writeLines|write_?string|WriteAllText|write_0600|file_put_contents|s3\.put_object|json\.dump\([^)]*open\(|INSERT INTO\b[^\n]*idempotency_key|writeCp\(|os\.open\(|os\.fdopen|fs::write|File\.write|kv\.put\(|wmill\.setState\(|> "\$1"|(?<!2)> ?"?\$?\{?(?:SF\b|[\w.-]*(?:key|kf|file|path))/iu;
const GIVEN_KEY =
  /\bidempotencyKey:? string\b|\b(?:(?:job_)?idempotency|job)_key(?:: str\b|\)$)|uuid5\(|Idempotency-Key"?: "?[a-z][a-z\d-]*"/mu;
const DELETES_KEY =
  /\bunlink(?:Sync)?\(|\brm(?:Sync)?\((?:key|kf|state)|\brm -f\b[^\n]*(?:key|kf|idem|state)|kv\.delete\(idem|File\.Delete\(/iu;
const KEY_CLEANUP_HELPER =
  /^\s*(?:(?:export\s+)?(?:async\s+)?function|def)\s+(?:clear|retire|remove|delete)_?(?:idempotency_?)?key\b/iu;
const REFUSED = /\b4\d\d\b|< ?500|-lt 500|HTTP 4|ext_rc/u;
const COMPLETED = /(?<![!=])={1,3} ?"completed"|[{(,[] ?"completed"|^\s*completed\)/u;
const JOB_ENDED = /fail|cancel|\.terminal\b|"terminal"|TERM|\*\)|!==? ?"completed"/u;
const READS_RESULT =
  /(?<!export_url.*)\/export\b|export_?results\(|\/extractions\/[^"'`]*\?\$\{params/iu;

const PAGES_TO_FIX: Readonly<Record<string, number>> = {};

type Fault = "deletes the key too early" | "saves no key";

interface Sample {
  readonly code: string;
  readonly language: string;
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
    if (groups === undefined) return [];
    const language = groups["language"] ?? "";
    if (UNRUNNABLE_LANGUAGES.has(language)) return [];
    const line = source.slice(0, index).split("\n").length;
    return [{ code: groups["code"] ?? "", language, line }];
  });
}

function usesBareUuidgen(code: string): boolean {
  return CALLS_UUIDGEN.test(code) && !UUID_FALLBACK.test(code);
}

function bareUuidgenSamples(): string[] {
  return docsPages(PROJECT_ROOT).flatMap((path): string[] => {
    const page = relative(PROJECT_ROOT, path);
    return samples(readFileSync(path, "utf8")).flatMap(({ code, language, line }): string[] => {
      if (!SHELL_LANGUAGES.has(language) || !usesBareUuidgen(code)) return [];
      return [`${page}:${String(line)}`];
    });
  });
}

function isWrapped(text: string, open: string, close: string): boolean {
  if (!text.startsWith(open) || !text.endsWith(close)) return false;
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === open) depth += 1;
    else if (char === close) depth -= 1;
    if (depth === 0 && index < text.length - 1) return false;
  }
  return depth === 0;
}

function unwrapGenerator(raw: string): string {
  let expr = raw
    .trim()
    .replace(/^\+/u, "")
    .trim()
    .replace(/^\[[^\]]+\]\s*\|\|\s*/u, "")
    .replace(/^[A-Za-z_]\w*=/u, "")
    .trim();
  for (let pass = 0; pass < MAX_UNWRAP_PASSES; pass += 1) {
    const prev = expr;
    expr = expr
      .replace(/\s*2>\/dev\/null\s*$/u, "")
      .replace(/\s*>\s*[^\s|&;)]+\s*$/u, "")
      .replace(/\s*\|\s*tr\s+'[^']+'\s+'[^']+'\s*$/u, "")
      .replace(/\s*2>\/dev\/null\s*$/u, "")
      .replace(/;\s*$/u, "")
      .trim();
    if (expr.length > 1 && expr.startsWith('"') && expr.endsWith('"')) {
      expr = expr.slice(1, -1).trim();
    } else if (expr.startsWith("$(") && isWrapped(expr.slice(1), "(", ")")) {
      expr = expr.slice(2, -1).trim();
    } else if (isWrapped(expr, "(", ")")) {
      expr = expr.slice(1, -1).trim();
    } else if (isWrapped(expr, "{", "}")) {
      expr = expr.slice(1, -1).trim();
    }
    if (expr === prev) break;
  }
  return expr;
}

function cleanBranch(raw: string): string {
  return raw
    .trim()
    .replace(/^\[[^\]]+\]\s*&&\s*/u, "")
    .replace(/^umask\s+\d+\s*&&\s*/u, "")
    .replace(/\s*2>\/dev\/null\s*$/u, "")
    .replace(/\s*>\s*[^\s|&;)]+\s*$/u, "")
    .replace(/\s*\|\s*tr\s+'[^']+'\s+'[^']+'\s*$/u, "")
    .replace(/\s*2>\/dev\/null\s*$/u, "")
    .replace(/;\s*$/u, "")
    .trim();
}

function guestWalletBranches(code: string): string[] {
  return code.split("\n").flatMap((line): string[] => {
    if (!UUID_GENERATOR_LINE.test(line) || CONDITION_LINE.test(line)) return [];
    const expr = unwrapGenerator(line);
    return expr
      .split(/\s*\|\|\s*/u)
      .map(cleanBranch)
      .filter((branch): boolean => branch !== "");
  });
}

function verifyUuidBranch(branch: string): string | undefined {
  if (/^uuidgen\b/u.test(branch) && !HAS_UUIDGEN) return undefined;
  const { status, stdout } = spawnSync("sh", ["-c", branch], { encoding: "utf8" });
  if (status !== 0) return `exited ${String(status)}`;
  const output = stdout.trim();
  return UUID_V4.test(output) ? undefined : `returned non-UUID-v4 ${JSON.stringify(output)}`;
}

function guestWalletBranchFaults(): string[] {
  const branches = new Map<string, string>();
  for (const path of docsPages(PROJECT_ROOT)) {
    const page = relative(PROJECT_ROOT, path);
    for (const { code, language, line } of samples(readFileSync(path, "utf8"))) {
      if (!SHELL_LANGUAGES.has(language) || !GUEST_WALLET_WRITE.test(code)) continue;
      for (const branch of guestWalletBranches(code)) {
        if (!branches.has(branch)) branches.set(branch, `${page}:${String(line)}`);
      }
    }
  }
  if (branches.size === 0) return ["found no guest-wallet shell UUID branches"];
  const faults: string[] = [];
  for (const [branch, location] of branches) {
    const fault = verifyUuidBranch(branch);
    if (fault !== undefined) faults.push(`${location} (${branch}): ${fault}`);
  }
  return faults;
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
      !/^\s*(?:\)|try|\{)/u.test(earlier),
  );
  const header = lines.slice(Math.max(0, start), index).filter((earlier) => earlier.trim() !== "");
  const end = header.findIndex((earlier): boolean => /(?:[{:]|then|\))$/u.test(earlier));
  return start === -1 ? line : [...header.slice(0, end === -1 ? 1 : end + 1), line].join("\n");
}

function deletesKeyTooEarly(code: string): boolean {
  const lines = code.split("\n");
  return lines.some((line, index): boolean => {
    if (!DELETES_KEY.test(line)) return false;
    const condition = conditionOf(lines, index);
    if (KEY_CLEANUP_HELPER.test(condition)) return false;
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
    "a key deleted before the export inside a function",
    [
      "def run():",
      '    key_file = Path("export.key")',
      "    key_file.write_text(key)",
      `    ${CREATE}`,
      `    ${DELETE}`,
      `    ${EXPORT}`,
    ].join("\n"),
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

  it("never call uuidgen in a shell sample without a fallback", (): void => {
    const pyFallback = "uuidgen || python3 -c 'import uuid; print(uuid.uuid4())'";
    expect(usesBareUuidgen("KEY=$(uuidgen)")).toBe(true);
    expect(usesBareUuidgen("uuidgen || openssl rand -hex 16")).toBe(true);
    expect(usesBareUuidgen("uuidgen || cat /proc/sys/kernel/random/uuid")).toBe(false);
    expect(usesBareUuidgen(pyFallback)).toBe(false);
    expect(bareUuidgenSamples()).toStrictEqual([]);
  });

  it("generate RFC 4122 UUID v4 keys on every guest-wallet shell fallback branch", (): void => {
    const sample = [
      "idempotency_key=$(",
      " (uuidgen || cat /proc/sys/kernel/random/uuid || openssl rand -hex 16)",
      " 2>/dev/null | tr '[:upper:]' '[:lower:]')",
    ].join("");
    expect(guestWalletBranches(sample)).toStrictEqual([
      "uuidgen",
      "cat /proc/sys/kernel/random/uuid",
      "openssl rand -hex 16",
    ]);
    const hexFault = verifyUuidBranch("openssl rand -hex 16");
    expect(hexFault?.startsWith("returned non-UUID-v4")).toBe(true);
    expect(guestWalletBranchFaults()).toStrictEqual([]);
  });
});
