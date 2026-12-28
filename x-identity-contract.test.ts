import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { docsSecurity } from "./product-contract.test.helpers.ts";
import { hasDocumentedField } from "./scripts/lib/documented-fields.ts";

const PROJECT_ROOT = dirname(fileURLToPath(import.meta.url));
const page = readFileSync(join(PROJECT_ROOT, "api-reference/account/x-identity.mdx"), "utf8");
const normalizedPage = page.replaceAll(/\s+/gu, " ");
const clearPage = readFileSync(
  join(PROJECT_ROOT, "api-reference/account/clear-x-identity.mdx"),
  "utf8",
);
const normalizedClearPage = clearPage.replaceAll(/\s+/gu, " ");

describe("set X identity documentation", (): void => {
  it("pins the OpenAPI security schemes", (): void => {
    expect.assertions(1);

    expect(docsSecurity("setXIdentity")).toStrictEqual([{ apiKey: [] }, { oauthBearer: [] }]);
  });

  it("documents the canonical request and response fields", (): void => {
    expect.assertions(1);

    expect({
      requestField: hasDocumentedField(page, "body", "username"),
      responseFields: ["success", "xUsername"].every((field) =>
        hasDocumentedField(page, "response", field),
      ),
      lowercase: normalizedPage.includes("The stored value becomes lowercase."),
    }).toStrictEqual({
      requestField: true,
      responseFields: true,
      lowercase: true,
    });
  });

  it("preserves focused Twitter handle search intent", (): void => {
    expect.assertions(1);

    expect(
      [
        'title: "Set your X identity handle, X (Twitter) API docs"',
        '"twitter handle"',
        '"X username"',
        "## Understand handle, display name, and user ID",
        "## Apply the identity to tweet style analysis",
        "## X (Twitter) username questions",
      ].every((snippet) => page.includes(snippet)),
    ).toBe(true);
  });

  it("separates stored identity from lookup and connection", (): void => {
    expect.assertions(1);

    expect({
      noConnection: normalizedPage.includes(
        "This endpoint changes one Xquik account field. It does not create an authenticated connection to X.",
      ),
      noLookup: normalizedPage.includes("This route does not look up an X profile."),
      noOwnership: normalizedPage.includes(
        "It also does not prove that the handle belongs to you.",
      ),
      noUserIdConversion: normalizedPage.includes(
        "This route does not convert an X (Twitter) ID to a username.",
      ),
      noUniqueConflict: !page.includes("x_username_taken") && !page.includes("### 409"),
      sharedHandle: normalizedPage.includes(
        "Multiple Xquik accounts can declare the same X handle without conflict.",
      ),
      clearLink: page.includes("/api-reference/account/clear-x-identity"),
    }).toStrictEqual({
      noConnection: true,
      noLookup: true,
      noOwnership: true,
      noUserIdConversion: true,
      noUniqueConflict: true,
      sharedHandle: true,
      clearLink: true,
    });
  });
});

describe("clear X identity documentation", (): void => {
  it("pins the OpenAPI security schemes", (): void => {
    expect.assertions(1);

    expect(docsSecurity("clearXIdentity")).toStrictEqual([{ apiKey: [] }, { oauthBearer: [] }]);
  });

  it("documents the idempotent clear contract and response field", (): void => {
    expect.assertions(1);

    expect({
      responseField: hasDocumentedField(clearPage, "response", "success"),
      idempotent: normalizedClearPage.includes(
        'It returns `200` with `{ "success": true }` even when no handle is currently stored.',
      ),
      noDisconnect: normalizedClearPage.includes(
        "It does not disconnect any connected X account, delete cached styles, or change anything on X.",
      ),
      setLink: clearPage.includes("/api-reference/account/x-identity"),
    }).toStrictEqual({
      responseField: true,
      idempotent: true,
      noDisconnect: true,
      setLink: true,
    });
  });
});
