import { createHmac } from "node:crypto";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { stopSubscriptions } from "@/lib/billing/cancel";
import { checkoutProvider } from "@/lib/billing/checkout";
import {
  APP_TAG,
  eventFromPaddle,
  paddleConfig,
  paddleProvider,
  signatureValid,
} from "@/lib/billing/paddle";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

const SECRET = "pdl_ntfset_test_secret";
const PRICES = { monthly: "pri_month", quarterly: "pri_quarter" };
const config = {
  environment: "sandbox" as const,
  clientToken: "test_client_token",
  apiKey: "test_api_key",
  webhookSecret: SECRET,
  prices: PRICES,
};

const sign = (body: string, ts = Math.floor(Date.now() / 1000)) =>
  `ts=${ts};h1=${createHmac("sha256", SECRET).update(`${ts}:${body}`).digest("hex")}`;

function subscription(overrides: Record<string, unknown> = {}, type = "subscription.created") {
  return {
    event_id: "evt_1",
    event_type: type,
    occurred_at: "2026-12-25T14:00:00.000000Z",
    notification_id: "ntf_1",
    data: {
      id: "sub_1",
      status: "active",
      custom_data: { app: APP_TAG, user_id: "user_1" },
      items: [{ price: { id: PRICES.monthly }, quantity: 1 }],
      current_billing_period: {
        starts_at: "2026-12-25T14:00:00.000000Z",
        ends_at: "2027-01-25T14:00:00.000000Z",
      },
      paused_at: null,
      ...overrides,
    },
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("paddleConfig", () => {
  const full = {
    PADDLE_ENV: "production" as const,
    PADDLE_CLIENT_TOKEN: "live_token",
    PADDLE_API_KEY: "key",
    PADDLE_WEBHOOK_SECRET: "secret",
  };

  test("uses the live prices on production unless told otherwise", () => {
    expect(paddleConfig(full)?.prices).toEqual({
      monthly: "pri_01mapndt8ztnyg5z0rj20fb38w",
      quarterly: "pri_01mapngknachha7248yp720bkd",
    });
    expect(
      paddleConfig({ ...full, PADDLE_PRICE_MONTHLY: "pri_a", PADDLE_PRICE_QUARTERLY: "pri_b" })
        ?.prices,
    ).toEqual({ monthly: "pri_a", quarterly: "pri_b" });
  });

  test.each(["PADDLE_ENV", "PADDLE_CLIENT_TOKEN", "PADDLE_API_KEY", "PADDLE_WEBHOOK_SECRET"])(
    "stays closed without %s",
    (name) => {
      expect(paddleConfig({ ...full, [name]: undefined })).toBeNull();
    },
  );

  test("needs its own prices on the sandbox", () => {
    expect(paddleConfig({ ...full, PADDLE_ENV: "sandbox" })).toBeNull();
  });

  test("opens checkout from the environment", () => {
    expect(checkoutProvider()).toBeNull();
    for (const [name, value] of Object.entries(full)) vi.stubEnv(name, value);
    expect(checkoutProvider()?.client).toEqual({ environment: "production", token: "live_token" });
  });
});

describe("signatureValid", () => {
  const body = JSON.stringify(subscription());

  test("accepts Paddle's signature", () => {
    expect(signatureValid(sign(body), body, SECRET)).toBe(true);
  });

  test("accepts any one of two signatures, as during a secret rotation", () => {
    const ts = Math.floor(Date.now() / 1000);
    const good = sign(body, ts).split(";h1=")[1];
    expect(signatureValid(`ts=${ts};h1=${"0".repeat(64)};h1=${good}`, body, SECRET)).toBe(true);
  });

  test.each([
    ["no header", null],
    ["no signature", `ts=${Math.floor(Date.now() / 1000)}`],
    ["no time", "h1=abc"],
    ["a signature that isn't hex", `ts=${Math.floor(Date.now() / 1000)};h1=zz`],
  ])("refuses %s", (_, header) => {
    expect(signatureValid(header, body, SECRET)).toBe(false);
  });

  test("refuses a changed body or another secret", () => {
    expect(signatureValid(sign(body), `${body} `, SECRET)).toBe(false);
    expect(signatureValid(sign(body), body, "another_secret")).toBe(false);
  });

  test("refuses an old signature", () => {
    const old = Math.floor(Date.now() / 1000) - 10 * 60;
    expect(signatureValid(sign(body, old), body, SECRET)).toBe(false);
  });
});

describe("eventFromPaddle", () => {
  test("opens the plan to the end of the paid period", () => {
    expect(eventFromPaddle(subscription(), PRICES)).toEqual({
      providerRef: "sub_1",
      userId: "user_1",
      plan: "monthly",
      endsAt: new Date("2027-01-25T14:00:00Z"),
      ended: false,
      occurredAt: new Date("2026-12-25T14:00:00Z"),
    });
  });

  test("knows the 3-month price", () => {
    const event = eventFromPaddle(
      subscription({ items: [{ price: { id: PRICES.quarterly } }] }, "subscription.updated"),
      PRICES,
    );
    expect(event).toMatchObject({ plan: "quarterly" });
  });

  test("ends the plan when the subscription is cancelled", () => {
    const event = eventFromPaddle(
      subscription({ status: "canceled", current_billing_period: null }, "subscription.canceled"),
      PRICES,
    );
    expect(event).toMatchObject({ ended: true, endsAt: new Date("2026-12-25T14:00:00Z") });
  });

  test("closes a paused plan from the day it paused, to open again on resume", () => {
    const event = eventFromPaddle(
      subscription(
        { status: "paused", current_billing_period: null, paused_at: "2027-01-25T14:00:00Z" },
        "subscription.paused",
      ),
      PRICES,
    );
    expect(event).toMatchObject({ ended: false, endsAt: new Date("2027-01-25T14:00:00Z") });
  });

  test("leaves access as paid while Paddle retries a renewal", () => {
    expect(eventFromPaddle(subscription({ status: "past_due" }), PRICES)).toBe("ignored");
  });

  test.each([
    ["another app's subscription", subscription({ custom_data: { workspace_id: "w1" } })],
    ["one with no custom data", subscription({ custom_data: null })],
    ["another price", subscription({ items: [{ price: { id: "pri_watchdog" } }] })],
    ["a transaction", { ...subscription(), event_type: "transaction.completed" }],
    ["an active one with no period", subscription({ current_billing_period: null })],
    ["a body it can't read", { event_type: "subscription.created", data: {} }],
    ["no body", null],
  ])("ignores %s", (_, body) => {
    expect(eventFromPaddle(body, PRICES)).toBe("ignored");
  });
});

describe("the Paddle provider", () => {
  const provider = paddleProvider(config);
  const webhook = (body: string, signature: string | null) =>
    new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      body,
      headers: signature ? { "Paddle-Signature": signature } : {},
    });

  test("opens checkout for the plan's price, tagged with the account", () => {
    expect(provider.client).toEqual({ environment: "sandbox", token: "test_client_token" });
    expect(provider.session({ userId: "user_1", email: "a@example.test", plan: "quarterly" })).toEqual({
      priceId: PRICES.quarterly,
      email: "a@example.test",
      customData: { app: "resumepro", user_id: "user_1" },
    });
  });

  test("reads a signed webhook and refuses an unsigned one", async () => {
    const body = JSON.stringify(subscription());
    expect(await provider.readWebhook(webhook(body, sign(body)))).toMatchObject({
      providerRef: "sub_1",
    });
    expect(await provider.readWebhook(webhook(body, null))).toBeNull();
  });

  test("cancels at once on Paddle's sandbox", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await provider.cancel("sub_1");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://sandbox-api.paddle.com/subscriptions/sub_1/cancel",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ effective_from: "immediately" }),
        headers: expect.objectContaining({ Authorization: "Bearer test_api_key" }),
      }),
    );
  });

  test("takes a subscription already cancelled as done", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 400 }))
      .mockResolvedValueOnce(Response.json({ data: { status: "canceled" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(provider.cancel("sub_1")).resolves.toBeUndefined();
  });

  test("throws when Paddle refuses and the subscription still runs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValueOnce(Response.json({ data: { status: "active" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(provider.cancel("sub_1")).rejects.toThrow("Paddle refused the cancel (500)");
  });

  test("uses Paddle's live API on production", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await paddleProvider({ ...config, environment: "production" }).cancel("sub_1");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.paddle.com/subscriptions/sub_1/cancel",
      expect.anything(),
    );
  });
});

describe("stopSubscriptions", () => {
  const live = {
    PADDLE_ENV: "production",
    PADDLE_CLIENT_TOKEN: "live_token",
    PADDLE_API_KEY: "key",
    PADDLE_WEBHOOK_SECRET: "secret",
  };

  test("does nothing for someone who never paid", async () => {
    const { user } = await createUserWithData();
    await expect(stopSubscriptions(user.id)).resolves.toBeUndefined();
  });

  test("cancels each running subscription, and only those", async () => {
    const { user } = await createUserWithData();
    await db.paidAccess.createMany({
      data: [
        { userId: user.id, source: "CHECKOUT", plan: "monthly", providerRef: `sub_a_${user.id}` },
        {
          userId: user.id,
          source: "CHECKOUT",
          plan: "monthly",
          providerRef: `sub_b_${user.id}`,
          revokedAt: new Date(),
        },
        { userId: user.id, source: "MANUAL", plan: "manual" },
      ],
    });
    for (const [name, value] of Object.entries(live)) vi.stubEnv(name, value);
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await stopSubscriptions(user.id);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.paddle.com/subscriptions/sub_a_${user.id}/cancel`,
      expect.anything(),
    );
  });

  test("throws when Paddle isn't set up to cancel with", async () => {
    const { user } = await createUserWithData();
    await db.paidAccess.create({
      data: { userId: user.id, source: "CHECKOUT", plan: "monthly", providerRef: `sub_${user.id}` },
    });

    await expect(stopSubscriptions(user.id)).rejects.toThrow("No checkout provider");
  });
});
