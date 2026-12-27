import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { z } from "zod";

const docsConfigSchema = z.looseObject({
  footer: z
    .looseObject({
      links: z
        .array(
          z.looseObject({
            header: z.string(),
            items: z.array(z.looseObject({ href: z.string(), label: z.string() })),
          }),
        )
        .optional(),
    })
    .optional(),
  redirects: z.array(z.looseObject({ destination: z.string(), source: z.string() })).optional(),
});

type DocsConfig = z.infer<typeof docsConfigSchema>;

const OWNERSHIP_TOKEN = "uda1iefj0dc1wig4yb4c3afl2m35st1ox7rufm0q4ljla00rmzazwhuyjvlgnzp2";

function docsConfig(): DocsConfig {
  return docsConfigSchema.parse(JSON.parse(readFileSync("docs.json", "utf8")));
}

describe("public security guidance", (): void => {
  it("keeps owner verification and security contacts discoverable", (): void => {
    expect.assertions(15);

    const config = docsConfig();
    const trustLinks = config.footer?.links?.find(
      (group): boolean => group.header === "Trust & support",
    )?.items;
    const securityPage = readFileSync("security.mdx", "utf8");
    const securityText = readFileSync("security.txt", "utf8");

    expect(config.redirects).toContainEqual({
      source: "/.well-known/security.txt",
      destination: "https://xquik.com/.well-known/security.txt",
    });
    expect(config.redirects).toContainEqual({
      source: "/security.txt",
      destination: "https://xquik.com/.well-known/security.txt",
    });
    expect(config.redirects).toContainEqual({
      source: "/introduction",
      destination: "/api-reference/overview",
    });
    expect(trustLinks).toStrictEqual([
      { label: "Security", href: "/security" },
      { label: "Support", href: "mailto:support@xquik.com" },
      { label: "Privacy", href: "https://xquik.com/en/privacy" },
      { label: "Terms", href: "https://xquik.com/en/terms" },
    ]);
    expect(securityText).toContain("Contact: mailto:support@xquik.com\n");
    expect(securityText).not.toContain("security@xquik.com");
    expect(securityText).toContain("Policy: https://docs.xquik.com/security\n");
    expect(securityPage).toContain(
      "[support@xquik.com](mailto:support@xquik.com) with the subject `Security report`",
    );
    expect(securityPage).toContain(
      "https://github.com/Xquik-dev/xquik-docs/security/advisories/new",
    );
    expect(securityPage).toContain("Progress updates at least every 14 days");
    expect(securityPage).toContain("Acknowledgement within 3 business days");
    expect(securityPage).toContain("Rewards can be monetary and depend on the bug's impact.");
    expect(securityPage).toContain("https://xquik.com/en/vulnerability-disclosure");
    expect(securityText).toContain("Policy: https://xquik.com/en/vulnerability-disclosure\n");
    expect(
      readFileSync(
        "gridinsoft-uda1iefj0dc1wig4yb4c3afl2m35st1ox7rufm0q4ljla00rmzazwhuyjvlgnzp2.txt",
        "utf8",
      ).trim(),
    ).toBe(OWNERSHIP_TOKEN);
  });

  it("redirects the well-known api-catalog endpoint to xquik.com", (): void => {
    expect.assertions(1);

    expect(docsConfig().redirects).toContainEqual({
      source: "/.well-known/api-catalog",
      destination: "https://xquik.com/.well-known/api-catalog",
    });
  });

  it("keeps renamed SEO routes redirected to specific keyword slugs", (): void => {
    expect.assertions(1);

    expect(docsConfig().redirects).toEqual(
      expect.arrayContaining([
        {
          source: "/quickstart",
          destination: "/x-api-quickstart",
        },
        {
          source: "/guides/read-data-richness",
          destination: "/guides/tweet-profile-api-fields",
        },
        {
          source: "/guides/tweet-search-export",
          destination: "/guides/tweet-scraper-csv-export",
        },
        {
          source: "/guides/types",
          destination: "/guides/x-api-typescript-types",
        },
        {
          source: "/mpp/overview",
          destination: "/mpp/machine-payments-protocol",
        },
        {
          source: "/sdks/csharp",
          destination: "/sdks/csharp-x-api-sdk",
        },
      ]),
    );
  });

  it("normalizes trailing slashes on nested documentation URLs", (): void => {
    expect.assertions(1);

    expect(docsConfig().redirects).toEqual(
      expect.arrayContaining([
        {
          source: "/:section/:slug*/",
          destination: "/:section/:slug*",
        },
      ]),
    );
  });

  it("renders alternatives icons without decorative image elements", (): void => {
    expect.assertions(3);

    const alternatives = readdirSync("alternatives")
      .filter((file): boolean => file.endsWith(".mdx"))
      .map((file): string => readFileSync(`alternatives/${file}`, "utf8"))
      .join("\n");
    const overview = readFileSync("twitter-api-alternatives.mdx", "utf8");

    expect(JSON.stringify(docsConfig())).not.toContain("/logo/x-only.svg");
    expect(overview).not.toContain('icon="/logo/x-only.svg"');
    expect(alternatives).not.toContain('icon="/logo/x-only.svg"');
  });
});
