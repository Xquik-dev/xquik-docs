import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { productRootTest } from "./product-contract.test.helpers.ts";
import type { Themes } from "./scripts/lib/features-page.ts";
import {
  FEATURES_CATALOG,
  FEATURES_PAGE,
  loadFeaturesThemes,
  withThemes,
} from "./scripts/lib/features-page.ts";

const BULLET = /^\s*[*+-] /u;
const FIXTURE: Themes = [
  { features: [{ id: "fast", line: "Reads are fast." }], heading: "Speed" },
  { features: [{ id: "fair", line: "Billing is fair." }], heading: "Billing" },
];
const TEMP_DIRS: string[] = [];

function git(cwd: string, args: readonly string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_AUTHOR_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
    },
    stdio: "pipe",
  }).trim();
}

function catalogModuleSource(line: string): string {
  return `export const OUTPUT_FEATURE_THEMES = [{ heading: "Speed", features: [{ id: "fast", line: ${JSON.stringify(line)} }] }];\n`;
}

function createRepoWithStaleHead(oldLine: string, newLine: string): string {
  const dir = mkdtempSync(join(tmpdir(), "xquik-features-repo-"));
  TEMP_DIRS.push(dir);
  git(dir, ["init", "-q", "-b", "master"]);
  const file = join(dir, FEATURES_CATALOG);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, catalogModuleSource(oldLine));
  git(dir, ["add", FEATURES_CATALOG]);
  git(dir, ["commit", "-qm", "old"]);
  const oldCommit = git(dir, ["rev-parse", "HEAD"]);
  writeFileSync(file, catalogModuleSource(newLine));
  git(dir, ["add", FEATURES_CATALOG]);
  git(dir, ["commit", "-qm", "new"]);
  const newCommit = git(dir, ["rev-parse", "HEAD"]);
  git(dir, ["update-ref", "refs/remotes/origin/master", newCommit]);
  git(dir, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master"]);
  git(dir, ["reset", "--hard", "-q", oldCommit]);
  return dir;
}

afterAll((): void => {
  for (const dir of TEMP_DIRS) {
    rmSync(dir, { force: true, recursive: true });
  }
});

describe("Features page", (): void => {
  productRootTest(
    "lists exactly the catalog's themes & lines, as the spec sync renders them",
    FEATURES_CATALOG,
    async (root): Promise<void> => {
      expect.assertions(1);

      const themes = await loadFeaturesThemes(root);
      const page = readFileSync(join(import.meta.dirname, FEATURES_PAGE), "utf8");

      expect(withThemes(page, themes)).toBe(page);
    },
  );

  it("reads origin/HEAD when an auto-discovered checkout is clean and behind origin", async (): Promise<void> => {
    expect.assertions(1);
    const repo = createRepoWithStaleHead("Old line.", "New line.");

    const themes = await loadFeaturesThemes(repo, {});

    expect(themes[0]?.features[0]?.line).toBe("New line.");
  });

  it("keeps the working tree when XQUIK_PRODUCT_ROOT is set explicitly", async (): Promise<void> => {
    expect.assertions(1);
    const repo = createRepoWithStaleHead("Old line.", "New line.");

    const themes = await loadFeaturesThemes(repo, { XQUIK_PRODUCT_ROOT: repo });

    expect(themes[0]?.features[0]?.line).toBe("Old line.");
  });

  it("keeps the working tree when the catalog file has uncommitted edits", async (): Promise<void> => {
    expect.assertions(1);
    const repo = createRepoWithStaleHead("Old line.", "New line.");
    writeFileSync(join(repo, FEATURES_CATALOG), catalogModuleSource("Dirty local line."));

    const themes = await loadFeaturesThemes(repo, {});

    expect(themes[0]?.features[0]?.line).toBe("Dirty local line.");
  });

  it("keeps the working tree when HEAD diverges ahead of origin", async (): Promise<void> => {
    expect.assertions(1);
    const repo = createRepoWithStaleHead("Old line.", "New line.");
    writeFileSync(join(repo, FEATURES_CATALOG), catalogModuleSource("Local branch line."));
    git(repo, ["add", FEATURES_CATALOG]);
    git(repo, ["commit", "-qm", "local branch"]);

    const themes = await loadFeaturesThemes(repo, {});

    expect(themes[0]?.features[0]?.line).toBe("Local branch line.");
  });

  it("keeps the intro free of feature bullets", (): void => {
    expect.assertions(1);
    const page = readFileSync(join(import.meta.dirname, FEATURES_PAGE), "utf8");
    const intro = page.slice(0, page.indexOf("\n## ")).split("\n");

    expect(intro.filter((row) => BULLET.test(row))).toStrictEqual([]);
  });

  it("renders each catalog theme between the intro & Next steps", (): void => {
    expect.assertions(1);
    const page =
      "---\ntitle: x\n---\n\nIntro.\n\n<section>\n\n## Old\n\n- Gone.\n\nA stray paragraph.\n\n</section>\n\n<section>\n\n## Next steps\n\nCards.\n\n</section>\n";

    expect(withThemes(page, FIXTURE)).toBe(
      "---\ntitle: x\n---\n\nIntro.\n\n<section>\n\n## Speed\n\n- Reads are fast.\n\n</section>\n\n<section>\n\n## Billing\n\n- Billing is fair.\n\n</section>\n\n<section>\n\n## Next steps\n\nCards.\n\n</section>\n",
    );
  });

  it("refuses a page without Next steps", (): void => {
    expect.assertions(1);
    expect(() => withThemes("Intro.\n\n## Speed\n\n- Reads are fast.\n", FIXTURE)).toThrow(
      "Next steps",
    );
  });
});
