import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { z } from "zod";

import { staleRemoteRef } from "./product-root.ts";

const FEATURES_PAGE = "api-reference/features.mdx";
const FEATURES_CATALOG = "lib/seo/output-features.ts";
const FIRST_SECTION = "\n<section>\n\n## ";
const NEXT_STEPS = "\n<section>\n\n## Next steps\n";

const catalogSchema = z.object({
  OUTPUT_FEATURE_THEMES: z.array(
    z.object({
      features: z.array(z.object({ id: z.string(), line: z.string() })),
      heading: z.string(),
    }),
  ),
});

type Themes = z.infer<typeof catalogSchema>["OUTPUT_FEATURE_THEMES"];

async function loadFeaturesThemes(
  root: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<Themes> {
  const remote = staleRemoteRef(root, FEATURES_CATALOG, env);
  if (remote === undefined) {
    const module: unknown = await import(pathToFileURL(join(root, FEATURES_CATALOG)).href);
    return catalogSchema.parse(module).OUTPUT_FEATURE_THEMES;
  }
  const source = execFileSync("git", ["show", `${remote}:${FEATURES_CATALOG}`], {
    cwd: root,
    encoding: "utf8",
    stdio: "pipe",
  });
  const js = new Bun.Transpiler({ loader: "ts" }).transformSync(source);
  const url = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
  const module: unknown = await import(url);
  return catalogSchema.parse(module).OUTPUT_FEATURE_THEMES;
}

function withThemes(page: string, themes: Themes): string {
  const start = page.indexOf(FIRST_SECTION);
  const end = page.indexOf(NEXT_STEPS);
  if (start === -1 || end < start)
    throw new Error(`${FEATURES_PAGE} needs its theme sections before "## Next steps".`);
  const sections = themes.map(
    ({ features, heading }) =>
      `<section>\n\n## ${heading}\n\n${features.map(({ line }) => `- ${line}`).join("\n")}\n\n</section>\n`,
  );
  return `${page.slice(0, start + 1)}${sections.join("\n")}${page.slice(end)}`;
}

export { catalogSchema, FEATURES_CATALOG, FEATURES_PAGE, loadFeaturesThemes, withThemes };
export type { Themes };
