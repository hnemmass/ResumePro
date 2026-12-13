import { describe, expect, test } from "vitest";
import vercel from "@/vercel.json";
import { buildSteps } from "@/scripts/vercel-build.mjs";

const migrate = ["prisma", "migrate", "deploy"];
const build = ["next", "build"];
const directUrl = "postgresql://user:secret@db.example.test/resumepro";

describe("build on Vercel", () => {
  test("migrates the live database before building for production", () => {
    const steps = buildSteps({ VERCEL_ENV: "production", DIRECT_URL: directUrl });

    expect(steps).toEqual([migrate, build]);
  });

  test.each([undefined, ""])(
    "stops a production build when DIRECT_URL is %j",
    (value) => {
      const env = { VERCEL_ENV: "production", DIRECT_URL: value };

      expect(() => buildSteps(env)).toThrow("DIRECT_URL");
    },
  );

  test.each(["preview", "development", undefined])(
    "leaves the database alone when VERCEL_ENV is %j",
    (name) => {
      const steps = buildSteps({ VERCEL_ENV: name, DIRECT_URL: directUrl });

      expect(steps).toEqual([build]);
    },
  );

  test("is what Vercel runs", () => {
    expect(vercel.buildCommand).toBe("node scripts/vercel-build.mjs");
  });

  test("deploys only the main branch", () => {
    expect(vercel.git.deploymentEnabled).toEqual({ "**": false, main: true });
  });
});
