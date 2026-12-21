import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

const REMOTE_REFS: readonly string[] = [
  "refs/remotes/origin/HEAD",
  "refs/remotes/origin/master",
  "refs/remotes/origin/main",
];

function configuredProductRoot(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | undefined {
  const configured = env["XQUIK_PRODUCT_ROOT"] ?? env["XQUIK_ROOT"] ?? "";
  return configured === "" ? undefined : configured;
}

function findProductRoot(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | undefined {
  const configured = configuredProductRoot(env);
  if (configured !== undefined) return configured;
  const commonDir = execFileSync(
    "git",
    ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    { cwd: import.meta.dirname, encoding: "utf8" },
  ).trim();
  const sibling = join(dirname(dirname(commonDir)), "xquik");
  return existsSync(join(sibling, "openapi.yaml")) ? sibling : undefined;
}

function gitOutput(cwd: string, args: readonly string[]): string | undefined {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
  } catch {
    return undefined;
  }
}

function remoteHead(root: string): string | undefined {
  for (const ref of REMOTE_REFS) {
    const commit = gitOutput(root, ["rev-parse", "--verify", ref]);
    if (commit !== undefined && commit !== "") return commit;
  }
  return undefined;
}

function staleRemoteRef(
  root: string,
  file: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | undefined {
  if (configuredProductRoot(env) !== undefined) return undefined;
  const head = gitOutput(root, ["rev-parse", "--verify", "HEAD"]);
  const remote = remoteHead(root);
  if (head === undefined || remote === undefined || head === remote) return undefined;
  if (gitOutput(root, ["merge-base", "--is-ancestor", head, remote]) === undefined)
    return undefined;
  if (gitOutput(root, ["status", "--porcelain", "--", file]) !== "") return undefined;
  if (gitOutput(root, ["cat-file", "-e", `${remote}:${file}`]) === undefined) return undefined;
  return remote;
}

export { configuredProductRoot, findProductRoot, staleRemoteRef };
