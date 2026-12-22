import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { it } from "vitest";

import { findProductRoot, staleRemoteRef } from "./scripts/lib/product-root.ts";
import { isList, isRecord } from "./scripts/lib/json-shape.ts";
import { documentedFields, leafName } from "./scripts/lib/documented-fields.ts";

type Spec = Record<string, unknown>;

function asRecord(value: unknown): Spec | undefined {
  return isRecord(value) ? value : undefined;
}

const PRODUCT_ROOT = findProductRoot();

const productSpec: Spec =
  asRecord(Bun.YAML.parse(readFileSync(join(import.meta.dirname, "openapi.yaml"), "utf8"))) ?? {};

function resolve(spec: Spec, value: unknown): Spec {
  let current = asRecord(value) ?? {};
  for (let hops = 0; typeof current["$ref"] === "string" && hops < 10; hops += 1) {
    const path = current["$ref"].replace(/^#\//u, "").split("/");
    current = asRecord(path.reduce<unknown>((node, key) => asRecord(node)?.[key], spec)) ?? {};
  }
  return current;
}

function propertyNames(spec: Spec, schema: unknown): string[] {
  const resolved = resolve(spec, schema);
  const allOf = resolved["allOf"];
  const parts = isList(allOf) ? allOf : [resolved];
  return parts
    .flatMap((part) => Object.keys(asRecord(resolve(spec, part)["properties"]) ?? {}))
    .toSorted();
}

interface ProductOperation {
  readonly parameters: readonly string[];
  readonly successFields: readonly string[];
  readonly itemFields: (property: string) => readonly string[];
}

function findOperation(spec: Spec, operationId: string): Spec | undefined {
  return Object.values(asRecord(spec["paths"]) ?? {})
    .flatMap((path) => Object.values(asRecord(path) ?? {}))
    .map((candidate) => asRecord(candidate))
    .find((candidate) => candidate?.["operationId"] === operationId);
}

function docsSecurity(operationId: string): unknown {
  return findOperation(productSpec, operationId)?.["security"];
}

function productOperation(spec: Spec, operationId: string): ProductOperation | undefined {
  const operation = findOperation(spec, operationId);
  if (operation === undefined) return undefined;
  const responses = asRecord(operation["responses"]) ?? {};
  const success = resolve(spec, responses["200"]);
  const body = asRecord(asRecord(success["content"])?.["application/json"])?.["schema"];
  const bodyProperties = (): Spec => {
    const resolved = resolve(spec, body);
    const allOf = resolved["allOf"];
    const parts = isList(allOf) ? allOf : [resolved];
    return Object.fromEntries(
      parts.flatMap((part) => Object.entries(asRecord(resolve(spec, part)["properties"]) ?? {})),
    );
  };
  return {
    itemFields: (property) => {
      const field = resolve(spec, bodyProperties()[property]);
      return propertyNames(spec, field["items"] ?? field);
    },
    parameters: (isList(operation["parameters"]) ? operation["parameters"] : []).map(
      (parameter) => {
        const resolved = resolve(spec, parameter);
        return `${String(resolved["name"])}${resolved["required"] === true ? "!" : ""}`;
      },
    ),
    successFields: propertyNames(spec, body),
  };
}

interface DocsContract {
  readonly parameters: readonly string[];
  readonly fields: readonly string[];
}

function docsContract(source: string): DocsContract {
  const documented = documentedFields(source);
  return {
    fields: documented
      .filter(({ kind }): boolean => kind === "response")
      .map(({ name }): string => leafName(name)),
    parameters: documented
      .filter(({ kind }): boolean => kind === "path" || kind === "query")
      .map(({ name, required }): string => `${name}${required ? "!" : ""}`)
      .toSorted(),
  };
}

function productCheck(name: string, run: (spec: Spec) => void): void {
  it(name, (): void => {
    run(productSpec);
  });
}

const PRODUCT_HINT =
  "needs the product checkout, so set XQUIK_PRODUCT_ROOT or clone xquik beside this repository";

function productRootTest(
  name: string,
  file: string,
  run: (root: string) => Promise<void> | void,
): void {
  if (PRODUCT_ROOT === undefined) {
    it.skip(`${name} (${PRODUCT_HINT})`);
    return;
  }
  it(name, (): Promise<void> | void => {
    if (!existsSync(join(PRODUCT_ROOT, file)) && staleRemoteRef(PRODUCT_ROOT, file) === undefined) {
      throw new Error(`${PRODUCT_ROOT} predates ${file}, so update it to xquik master`);
    }
    return run(PRODUCT_ROOT);
  });
}

export { docsContract, docsSecurity, productCheck, productOperation, productRootTest };
