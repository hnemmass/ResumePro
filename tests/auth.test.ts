import { createHash, randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/auth/[...all]/route";
import { POST as CONFIRM } from "@/app/sign-in/confirm/verify/route";
import { auth } from "@/lib/auth/auth";
import { getCurrentUser, requireUser } from "@/lib/auth/require-user";
import { pendingLinkEmail } from "@/lib/auth/link-token";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";

const sent = vi.hoisted(() => [] as { email: string; url: string }[]);
const request = vi.hoisted(() => ({ headers: new Headers() }));
const mail = vi.hoisted(() => ({ down: false }));

// The email service and Next's request scope are the only things faked.
vi.mock("@/lib/auth/send-magic-link", () => ({
  createMagicLinkSender: () => async (link: { email: string; url: string }) => {
    if (mail.down) throw new Error("email service is down");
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
/** Far enough back that a clock correction cannot make a link valid again. */
const PAST_MS = 60_000;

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

const tokenIn = (url: string) => new URL(url).searchParams.get("token") ?? "";

/** What pressing the button on the confirm page sends. */
function confirmLink(url: string, headers: Record<string, string> = {}) {
  return CONFIRM(
    new Request(`${ORIGIN}/sign-in/confirm/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: ORIGIN,
        "x-forwarded-for": newIp(),
        ...headers,
      },
      body: new URLSearchParams({ token: tokenIn(url) }),
    }),
  );
}

const verifyUrl = (url: string) =>
  `${ORIGIN}/api/auth/magic-link/verify?token=${tokenIn(url)}&callbackURL=/`;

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
  return cookiesFrom(await confirmLink(await linkFor(email)));
}

beforeEach(async () => {
  request.headers = new Headers();
  mail.down = false;
  vi.restoreAllMocks();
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
    const response = await confirmLink(await linkFor(newEmail()));

    expect(response.headers.getSetCookie().join()).toMatch(/HttpOnly/i);
  });

  test("does not store the token it sends", async () => {
    const token = tokenIn(await linkFor(newEmail()));

    const rows = await db.verification.findMany();

    expect(token).not.toBe("");
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  test("works only once", async () => {
    const url = await linkFor(newEmail());
    await confirmLink(url);

    const second = await confirmLink(url);

    expect(second.headers.get("location")).toContain("error=INVALID_TOKEN");
    expect(second.headers.getSetCookie()).toEqual([]);
  });

  test("stops working when it expires", async () => {
    const email = newEmail();
    const url = await linkFor(email);
    await db.verification.updateMany({
      where: { value: { contains: email } },
      data: { expiresAt: new Date(Date.now() - PAST_MS) },
    });

    const response = await confirmLink(url);

    expect(response.headers.get("location")).toContain("error=");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await db.user.findUnique({ where: { email } })).toBeNull();
  });

  test("sends no link that would redirect to another site", async () => {
    const email = newEmail();

    const response = await post("/sign-in/magic-link", {
      email,
      callbackURL: "https://attacker.example",
    });

    expect(response.status).toBe(403);
    expect(sent.filter((item) => item.email === email)).toEqual([]);
  });

  test("lands on the applications screen", async () => {
    const response = await confirmLink(await linkFor(newEmail()));

    expect(response.headers.get("location")).toBe(`${ORIGIN}/applications`);
  });
});

describe("confirm page", () => {
  test("is where the emailed link points", async () => {
    const url = new URL(await linkFor(newEmail()));

    expect(url.origin).toBe(ORIGIN);
    expect(url.pathname).toBe("/sign-in/confirm");
    expect(url.searchParams.get("token")).toBeTruthy();
  });

  test("cannot be skipped by opening the verify address", async () => {
    const url = await linkFor(newEmail());

    const response = await GET(
      new Request(verifyUrl(url), { headers: { "x-forwarded-for": newIp() } }),
    );

    expect(response.headers.getSetCookie()).toEqual([]);
    const target = new URL(response.headers.get("location") ?? "");
    expect(target.pathname).toBe("/sign-in/confirm");
    expect(target.searchParams.get("token")).toBe(tokenIn(url));
  });

  test("leaves the link usable after it is only opened", async () => {
    const url = await linkFor(newEmail());
    await GET(new Request(verifyUrl(url)));

    const response = await confirmLink(url);

    expect(response.headers.getSetCookie()).not.toEqual([]);
  });

  test.each([
    ["another site", "https://attacker.example"],
    ["an unnamed page", "null"],
    ["no origin", ""],
  ])("refuses a button press from %s", async (_case, origin) => {
    const url = await linkFor(newEmail());

    const response = await confirmLink(url, { origin });

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("sends a press with no token back to sign-in", async () => {
    const response = await confirmLink(`${ORIGIN}/sign-in/confirm`);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/sign-in?error=INVALID_TOKEN`,
    );
  });

  test("sends a used link back to sign-in", async () => {
    const url = await linkFor(newEmail());
    await confirmLink(url);

    const response = await confirmLink(url);

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/sign-in?error=INVALID_TOKEN`,
    );
  });

  test("is not locked by another site loading the verify address", async () => {
    const url = await linkFor(newEmail());
    const ip = { "x-forwarded-for": newIp() };
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await GET(new Request(verifyUrl(url), { headers: ip }));
    }

    const response = await confirmLink(url, ip);

    expect(response.headers.get("location")).toBe(`${ORIGIN}/applications`);
  });

  test("returns to sign-in when signing in fails on the server", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(
      new Response(null, { status: 500 }),
    );
    const written = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    const response = await confirmLink(`${ORIGIN}/sign-in/confirm?token=x`);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/sign-in?error=FAILED`,
    );
    expect(written.mock.calls.join()).toContain("sign-in failed");
  });

  test("limits repeated presses from one address", async () => {
    const headers = { "x-forwarded-for": newIp() };
    const url = `${ORIGIN}/sign-in/confirm?token=wrong`;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await confirmLink(url, headers);
    }

    const response = await confirmLink(url, headers);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/sign-in?error=RATE_LIMITED`,
    );
  });
});

describe("requests from another site", () => {
  test("cannot act with a signed-in browser's cookie", async () => {
    const cookie = await signIn(newEmail());

    const response = await post(
      "/sign-out",
      {},
      { cookie, origin: "https://attacker.example" },
    );

    expect(response.status).toBe(403);
    request.headers = new Headers({ cookie });
    expect(await getCurrentUser()).not.toBeNull();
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

describe("per address limit", () => {
  const sentTo = (email: string) =>
    sent.filter((item) => item.email.toLowerCase() === email).length;

  test("stops one inbox being flooded from many addresses", async () => {
    const email = newEmail();
    for (let attempt = 0; attempt < 3; attempt += 1) await askForLink(email);

    const response = await askForLink(email.toUpperCase().replace(".TEST", ".test"));

    // Looks the same as a sent link, so it tells a sender nothing.
    expect(response.status).toBe(200);
    expect(sentTo(email)).toBe(3);
  });

  test("allows a new link once the earlier ones expire", async () => {
    const email = newEmail();
    for (let attempt = 0; attempt < 4; attempt += 1) await askForLink(email);
    await db.verification.updateMany({
      where: { value: { contains: email } },
      data: { expiresAt: new Date(Date.now() - PAST_MS) },
    });

    await askForLink(email);

    expect(sentTo(email)).toBe(4);
  });
});

describe("rows that are not sign-in links", () => {
  test("are refused when a caller tries to plant an address", async () => {
    const response = await post("/sign-in/social", {
      provider: "google",
      additionalData: { email: newEmail() },
    });

    expect(response.status).toBe(400);
  });

  test("do not count toward the limit for an address", async () => {
    const email = newEmail();
    for (let i = 0; i < 3; i++) {
      await db.verification.create({
        data: {
          id: randomUUID(),
          identifier: randomUUID(),
          value: JSON.stringify({ email }),
          expiresAt: new Date(Date.now() + PAST_MS),
        },
      });
    }

    await askForLink(email);

    expect(sent.filter((link) => link.email === email)).toHaveLength(1);
  });
});

describe("who a link signs in", () => {
  test("is the address it was sent to, and asking does not use it up", async () => {
    const email = newEmail();
    const url = await linkFor(email);

    expect(await pendingLinkEmail(tokenIn(url))).toBe(email);
    expect((await confirmLink(url)).headers.getSetCookie()).not.toEqual([]);
  });

  test("is nobody once the link is used", async () => {
    const url = await linkFor(newEmail());
    await confirmLink(url);

    expect(await pendingLinkEmail(tokenIn(url))).toBeNull();
  });

  test("is nobody once the link has expired", async () => {
    const email = newEmail();
    const url = await linkFor(email);
    await db.verification.updateMany({
      where: { value: { contains: email } },
      data: { expiresAt: new Date(Date.now() - PAST_MS) },
    });

    expect(await pendingLinkEmail(tokenIn(url))).toBeNull();
  });

  test("is nobody for a made-up token", async () => {
    expect(await pendingLinkEmail("made-up")).toBeNull();
  });

  test.each(["not json", "{}", '{"email":5}'])(
    "is nobody when the stored row reads %s",
    async (value) => {
      const url = await linkFor(newEmail());
      const token = tokenIn(url);
      const hash = createHash("sha256").update(token).digest("base64url");
      await db.verification.updateMany({
        where: { identifier: `magic-link:${hash}` },
        data: { value },
      });

      expect(await pendingLinkEmail(token)).toBeNull();
    },
  );
});

describe("when the email cannot be sent", () => {
  test("says so and keeps no link behind", async () => {
    const email = newEmail();
    mail.down = true;

    const response = await askForLink(email);

    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(
      await db.verification.count({ where: { value: { contains: email } } }),
    ).toBe(0);
  });

  test("still sends once the service is back", async () => {
    const email = newEmail();
    mail.down = true;
    for (let attempt = 0; attempt < 3; attempt += 1) await askForLink(email);
    mail.down = false;

    await askForLink(email);

    expect(sent.filter((item) => item.email === email)).toHaveLength(1);
  });
});

describe("link request input", () => {
  test.each([
    ["name", { name: "Someone Else" }],
    ["metadata", { metadata: { note: "x" } }],
  ])("refuses a %s from an anonymous caller", async (_field, extra) => {
    const email = newEmail();

    const response = await post("/sign-in/magic-link", { email, ...extra });

    expect(response.status).toBe(400);
    expect(
      await db.verification.count({ where: { value: { contains: email } } }),
    ).toBe(0);
  });
});

describe("unused endpoints", () => {
  test.each([
    ["GET", "/list-sessions"],
    ["GET", "/account-info"],
    ["POST", "/get-access-token"],
    ["POST", "/refresh-token"],
    ["POST", "/update-user"],
    ["POST", "/update-session"],
  ])("%s %s is not served", async (method, path) => {
    const cookie = await signIn(newEmail());

    const response =
      method === "GET"
        ? await GET(new Request(`${ORIGIN}/api/auth${path}`, { headers: { cookie } }))
        : await post(path, {}, { cookie });

    expect(response.status).toBe(404);
  });
});

describe("Google", () => {
  test("refuses an ID token posted straight to us", async () => {
    const response = await post("/sign-in/social", {
      provider: "google",
      idToken: { token: "header.payload.signature" },
    });

    expect(response.status).toBe(404);
  });

  test("never stores the ID token", async () => {
    const { internalAdapter } = await auth.$context;
    const { id: userId } = await db.user.create({
      data: { id: randomUUID(), name: "Sam", email: newEmail() },
    });

    const account = await internalAdapter.createAccount({
      userId,
      providerId: "google",
      accountId: userId,
      idToken: "first-token",
    });
    await internalAdapter.updateAccount(account.id, { idToken: "next-token" });

    const stored = await db.account.findUniqueOrThrow({
      where: { id: account.id },
    });
    expect(stored.idToken).toBeNull();
  });

  test("gives no session for an address Google has not verified", async () => {
    const { socialProviders } = await auth.$context;
    const google = socialProviders.find((provider) => provider.id === "google");

    expect(google?.options).toMatchObject({ requireEmailVerification: true });
  });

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
    const response = await confirmLink(unused);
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
