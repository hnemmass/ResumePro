import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/auth/[...all]/route";
import { getCurrentUser, requireUser } from "@/lib/auth/require-user";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";

const sent = vi.hoisted(() => [] as { email: string; url: string }[]);
const request = vi.hoisted(() => ({ headers: new Headers() }));

// The email service and Next's request scope are the only things faked.
vi.mock("@/lib/auth/send-magic-link", () => ({
  createMagicLinkSender: () => async (link: { email: string; url: string }) => {
    sent.push(link);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

const ORIGIN = "http://localhost:3000";

const newIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
const newEmail = () => `${randomUUID()}@example.test`;

function post(path: string, body: unknown, headers: HeadersInit = {}) {
  return POST(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        "x-forwarded-for": newIp(),
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

const askForLink = (email: string, ip = newIp()) =>
  post("/sign-in/magic-link", { email }, { "x-forwarded-for": ip });

const followLink = (url: string) =>
  GET(new Request(url, { headers: { "x-forwarded-for": newIp() } }));

/** The cookies a browser would send back after this response. */
const cookiesFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

async function linkFor(email: string): Promise<string> {
  await askForLink(email);
  const link = sent.findLast((item) => item.email === email);
  if (!link) throw new Error("no link was sent");
  return link.url;
}

async function signIn(email: string): Promise<string> {
  return cookiesFrom(await followLink(await linkFor(email)));
}

beforeEach(async () => {
  request.headers = new Headers();
  await db.rateLimit.deleteMany();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.verification.deleteMany();
  await db.rateLimit.deleteMany();
  await db.$disconnect();
});

describe("email link", () => {
  test("signs up a new address and starts a session", async () => {
    const email = newEmail();

    const cookie = await signIn(email);

    request.headers = new Headers({ cookie });
    expect((await requireUser()).email).toBe(email);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerified).toBe(true);
  });

  test("sets a cookie that scripts cannot read", async () => {
    const response = await followLink(await linkFor(newEmail()));

    expect(response.headers.getSetCookie().join()).toMatch(/HttpOnly/i);
  });

  test("does not store the token it sends", async () => {
    const url = await linkFor(newEmail());
    const token = new URL(url).searchParams.get("token") ?? "";

    const rows = await db.verification.findMany();

    expect(token).not.toBe("");
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  test("works only once", async () => {
    const url = await linkFor(newEmail());
    await followLink(url);

    const second = await followLink(url);

    expect(second.headers.get("location")).toContain("error=INVALID_TOKEN");
    expect(second.headers.getSetCookie()).toEqual([]);
  });

  test("stops working when it expires", async () => {
    const email = newEmail();
    const url = await linkFor(email);
    await db.verification.updateMany({
      where: { value: { contains: email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await followLink(url);

    expect(response.headers.get("location")).toContain("error=");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await db.user.findUnique({ where: { email } })).toBeNull();
  });

  test("does not redirect to another site", async () => {
    const response = await post("/sign-in/magic-link", {
      email: newEmail(),
      callbackURL: "https://attacker.example",
    });

    // The request is taken, so the check has to hold when the link is followed.
    const url = response.ok ? sent.at(-1)?.url : undefined;
    const target = url ? await followLink(url) : response;

    expect(target.status).toBe(403);
  });
});

describe("rate limit", () => {
  test("stops repeated link requests from one address", async () => {
    const ip = newIp();
    const statuses: number[] = [];
    const before = sent.length;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      statuses.push((await askForLink(newEmail(), ip)).status);
    }

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(sent.length - before).toBe(5);
    // Kept in the database, so it holds across server instances.
    expect(await db.rateLimit.count()).toBeGreaterThan(0);
  });

  test("does not block anyone else", async () => {
    const ip = newIp();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await askForLink(newEmail(), ip);
    }

    expect((await askForLink(newEmail())).status).toBe(200);
  });
});

describe("signed-out access", () => {
  test("is sent to sign-in", async () => {
    expect(await getCurrentUser()).toBeNull();
    await expect(requireUser()).rejects.toThrow("redirect:/sign-in");
  });

  test("is not fooled by a made-up session cookie", async () => {
    request.headers = new Headers({
      cookie: "better-auth.session_token=made-up",
    });

    await expect(requireUser()).rejects.toThrow("redirect:/sign-in");
  });

  test("includes a cookie kept after signing out", async () => {
    const cookie = await signIn(newEmail());

    await post("/sign-out", {}, { cookie });

    request.headers = new Headers({ cookie });
    await expect(requireUser()).rejects.toThrow("redirect:/sign-in");
  });
});

describe("Google", () => {
  test("sends the browser to Google with our callback address", async () => {
    const response = await post("/sign-in/social", { provider: "google" });

    const { url } = (await response.json()) as { url: string };
    const target = new URL(url);
    expect(target.hostname).toBe("accounts.google.com");
    expect(target.searchParams.get("redirect_uri")).toBe(
      `${ORIGIN}/api/auth/callback/google`,
    );
  });
});

describe("account deletion", () => {
  test("ends the session", async () => {
    const email = newEmail();
    const cookie = await signIn(email);
    const { id } = await db.user.findUniqueOrThrow({ where: { email } });

    await deleteUser(id);

    request.headers = new Headers({ cookie });
    await expect(requireUser()).rejects.toThrow("redirect:/sign-in");
  });

  test("removes unused links holding the address, however typed", async () => {
    const email = newEmail();
    await signIn(email);
    const unused = await linkFor(email.toUpperCase().replace(".TEST", ".test"));
    const { id } = await db.user.findUniqueOrThrow({ where: { email } });

    await deleteUser(id);

    const rows = await db.verification.findMany();
    expect(JSON.stringify(rows).toLowerCase()).not.toContain(email);
    const response = await followLink(unused);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("keeps links for an address that only looks similar", async () => {
    const tag = randomUUID();
    const email = `a_b-${tag}@example.test`;
    const lookalike = `axb-${tag}@example.test`;
    await signIn(email);
    await askForLink(lookalike);
    const { id } = await db.user.findUniqueOrThrow({ where: { email } });

    await deleteUser(id);

    const rows = await db.verification.findMany({
      where: { value: { contains: lookalike } },
    });
    expect(rows).toHaveLength(1);
  });
});
