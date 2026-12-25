import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/billing/webhook/route";
import { startCheckout } from "@/app/upgrade/actions";
import { grantAccess, paidStatus, type CheckoutEvent } from "@/lib/billing/access";
import type { CheckoutProvider } from "@/lib/billing/checkout";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

type User = { id: string; email: string; emailVerified: boolean };

const current = vi.hoisted(() => ({
  user: null as User | null,
  provider: null as CheckoutProvider | null,
}));

vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => {
    if (!current.user) throw new Error("redirect:/sign-in");
    return current.user;
  },
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/billing/checkout", () => ({
  checkoutProvider: () => current.provider,
}));

function fakeProvider(overrides: Partial<CheckoutProvider> = {}): CheckoutProvider {
  return {
    name: "fake",
    client: { environment: "sandbox", token: "test_token" },
    session: vi.fn(({ userId, email, plan }) => ({
      priceId: `pri_${plan}`,
      email,
      customData: { app: "resumepro", user_id: userId },
    })),
    readWebhook: vi.fn(async () => null),
    cancel: vi.fn(async () => {}),
    ...overrides,
  };
}

const choose = (plan?: string) => {
  const data = new FormData();
  if (plan !== undefined) data.set("plan", plan);
  return data;
};

async function signedIn() {
  const { user } = await createUserWithData();
  current.user = { id: user.id, email: user.email, emailVerified: true };
  return current.user;
}

const webhook = () =>
  POST(new Request("http://localhost:3000/api/billing/webhook", { method: "POST", body: "{}" }));

let written = "";
const logged = () => written;

beforeEach(() => {
  current.user = null;
  current.provider = null;
  written = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    written += String(chunk);
    return true;
  });
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("start checkout", () => {
  test("is refused when signed out", async () => {
    await expect(startCheckout({}, choose("monthly"))).rejects.toThrow("redirect:/sign-in");
  });

  test.each([undefined, "", "lifetime", "toString"])("refuses the plan %j", async (plan) => {
    await signedIn();
    current.provider = fakeProvider();

    expect(await startCheckout({}, choose(plan))).toEqual({ error: "Choose 1 month or 3 months." });
    expect(current.provider.session).not.toHaveBeenCalled();
  });

  test("says checkout isn't open while no provider is set up", async () => {
    await signedIn();

    expect(await startCheckout({}, choose("monthly"))).toEqual({
      error: "Checkout isn't open yet.",
    });
  });

  test("opens the provider's checkout for their plan and their account", async () => {
    const user = await signedIn();
    current.provider = fakeProvider();

    expect(await startCheckout({}, choose("quarterly"))).toEqual({
      checkout: {
        client: { environment: "sandbox", token: "test_token" },
        session: {
          priceId: "pri_quarterly",
          email: user.email,
          customData: { app: "resumepro", user_id: user.id },
        },
      },
    });
    expect(current.provider.session).toHaveBeenCalledWith({
      userId: user.id,
      email: user.email,
      plan: "quarterly",
    });
  });

  test("doesn't charge someone who already has the plan", async () => {
    const user = await signedIn();
    await grantAccess({ userId: user.id, months: 1, by: "admin@example.test" });
    current.provider = fakeProvider();

    expect(await startCheckout({}, choose("monthly"))).toEqual({
      error: "You already have the paid plan.",
    });
    expect(current.provider.session).not.toHaveBeenCalled();
  });

  test("says so when the provider fails", async () => {
    await signedIn();
    current.provider = fakeProvider({
      session: () => {
        throw new Error("down");
      },
    });

    expect(await startCheckout({}, choose("monthly"))).toEqual({
      error: "We couldn't open checkout. Nothing was charged. Try again.",
    });
  });
});

describe("the checkout webhook", () => {
  test("is not there while no provider is set up", async () => {
    expect((await webhook()).status).toBe(404);
  });

  test("refuses what the provider can't read or verify", async () => {
    current.provider = fakeProvider({
      readWebhook: async () => {
        throw new Error("bad signature");
      },
    });
    expect((await webhook()).status).toBe(400);

    current.provider = fakeProvider();
    expect((await webhook()).status).toBe(400);
  });

  test("answers a genuine webhook about something else, so it isn't sent again", async () => {
    current.provider = fakeProvider({ readWebhook: async () => "ignored" });

    expect((await webhook()).status).toBe(200);
  });

  test("opens the plan for the account the payment names", async () => {
    const { user } = await createUserWithData();
    const event: CheckoutEvent = {
      providerRef: `sub_${user.id}`,
      userId: user.id,
      plan: "monthly",
      endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      ended: false,
      occurredAt: new Date(),
    };
    current.provider = fakeProvider({ readWebhook: async () => event });

    expect((await webhook()).status).toBe(200);
    expect((await paidStatus(user.id)).paid).toBe(true);
  });

  test("answers, and logs for matching by hand, a subscription for another account", async () => {
    const { user: owner } = await createUserWithData();
    const { user: other } = await createUserWithData();
    const event: CheckoutEvent = {
      providerRef: `sub_${owner.id}`,
      userId: owner.id,
      plan: "monthly",
      endsAt: null,
      ended: false,
      occurredAt: new Date(),
    };
    current.provider = fakeProvider({ readWebhook: async () => event });
    await webhook();

    current.provider = fakeProvider({
      readWebhook: async () => ({ ...event, userId: other.id }),
    });
    expect((await webhook()).status).toBe(200);
    expect((await paidStatus(other.id)).paid).toBe(false);
    expect(logged()).toContain(`sub_${owner.id}`);
  });

  test("answers, and logs, a subscription whose account is gone", async () => {
    current.provider = fakeProvider({
      readWebhook: async () => ({
        providerRef: "sub_gone",
        userId: "no-such-user",
        plan: "monthly",
        endsAt: null,
        ended: false,
        occurredAt: new Date(),
      }),
    });

    expect((await webhook()).status).toBe(200);
    expect(logged()).toContain("CheckoutUserGoneError");
  });

  test("asks the provider to send it again when it can't be saved", async () => {
    current.provider = fakeProvider({
      readWebhook: async () => ({
        providerRef: "",
        userId: "any-user",
        plan: "monthly",
        endsAt: null,
        ended: false,
        occurredAt: new Date(),
      }),
    });

    expect((await webhook()).status).toBe(500);
  });
});
