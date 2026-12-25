import { beforeEach, afterAll, describe, expect, test, vi } from "vitest";
import { deleteAccount, signOut } from "@/app/account/actions";
import * as account from "@/lib/db/account";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

const current = vi.hoisted(() => ({ user: null as { id: string } | null }));
const signOutCall = vi.hoisted(() => vi.fn(async () => ({ success: true })));

// Session reading is covered by auth.test.ts; here only who is signed in matters.
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => {
    if (!current.user) throw new Error("redirect:/sign-in");
    return current.user;
  },
}));
vi.mock("@/lib/auth/auth", () => ({ auth: { api: { signOut: signOutCall } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

const form = (confirmation?: string) => {
  const data = new FormData();
  if (confirmation !== undefined) data.set("confirmation", confirmation);
  return data;
};
const exists = async (id: string) =>
  (await db.user.count({ where: { id } })) === 1;

beforeEach(() => {
  current.user = null;
  signOutCall.mockClear();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("delete account", () => {
  test("is refused when signed out", async () => {
    await expect(deleteAccount({}, form("DELETE"))).rejects.toThrow(
      "redirect:/sign-in",
    );
  });

  test.each([undefined, "", "delete", "DELETE "])(
    "keeps the account when the confirmation is %j",
    async (confirmation) => {
      const { user } = await createUserWithData();
      current.user = user;

      const state = await deleteAccount({}, form(confirmation));

      expect(state.error).toBe("Type DELETE to confirm.");
      expect(await exists(user.id)).toBe(true);
    },
  );

  test("removes only the signed-in user, then signs out", async () => {
    const { user } = await createUserWithData();
    const other = await createUserWithData();
    current.user = user;
    const data = form("DELETE");
    data.set("userId", other.user.id);

    await expect(deleteAccount({}, data)).rejects.toThrow(
      "redirect:/sign-in?deleted=1",
    );

    expect(await exists(user.id)).toBe(false);
    expect(await exists(other.user.id)).toBe(true);
    expect(signOutCall).toHaveBeenCalledOnce();
  });

  test("says so when deleting fails, without the reason", async () => {
    const { user } = await createUserWithData();
    current.user = user;
    vi.spyOn(account, "deleteUser").mockRejectedValue(
      new Error("connection refused at 10.0.0.1"),
    );
    const written = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    const state = await deleteAccount({}, form("DELETE"));

    expect(state.error).toBe(
      "We couldn't delete your account. Nothing was removed. Try again.",
    );
    expect(written.mock.calls.join()).toContain("account deletion failed");
    expect(signOutCall).not.toHaveBeenCalled();
  });
});

describe("sign out", () => {
  test("keeps the account when its paid plan can't be stopped", async () => {
    const { user } = await createUserWithData();
    current.user = user;
    await db.paidAccess.create({
      data: { userId: user.id, source: "CHECKOUT", plan: "monthly", providerRef: `sub_${user.id}` },
    });

    const state = await deleteAccount({}, form("DELETE"));

    expect(state.error).toBe(
      "We couldn't stop your paid plan, so nothing was removed. Try again.",
    );
    expect(await exists(user.id)).toBe(true);
  });

  test("ends the session and returns to sign-in", async () => {
    await expect(signOut()).rejects.toThrow("redirect:/sign-in");

    expect(signOutCall).toHaveBeenCalledOnce();
  });
});
