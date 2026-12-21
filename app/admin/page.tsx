import type { Metadata } from "next";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdmin } from "@/lib/admin/access";
import { adminTotals, adminUsers, type CostLine, USER_LIST_SIZE } from "@/lib/admin/overview";
import { formatDay, planLabel } from "@/lib/billing/describe";
import { planFrom } from "@/lib/billing/paid";
import { AccessForms } from "./access-forms";

export const metadata: Metadata = {
  title: "Admin · ResumePro",
  robots: { index: false, follow: false },
};

const usd = (value: number) => `$${value.toFixed(value < 1 ? 4 : 2)}`;
const total = (lines: CostLine[]) => lines.reduce((sum, line) => sum + line.costUsd, 0);

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-36 flex-1 flex-col rounded-lg border border-primary/15 bg-tint px-4 py-3">
      <dt className="text-sm">{label}</dt>
      <dd className="text-title font-semibold text-primary">{value}</dd>
    </div>
  );
}

function CostTable({ day, month }: { day: CostLine[]; month: CostLine[] }) {
  const purposes = [...new Set([...month, ...day].map(({ purpose }) => purpose))].sort();
  if (purposes.length === 0) return <p>No AI calls in the last 30 days.</p>;
  const cell = (lines: CostLine[], purpose: string) => {
    const line = lines.find((entry) => entry.purpose === purpose);
    return line ? `${usd(line.costUsd)} (${line.calls})` : "none";
  };

  return (
    <table className="w-full text-left text-sm">
      <caption className="mb-2 text-left font-semibold">AI cost by kind of call, with the number of calls</caption>
      <thead>
        <tr className="border-b">
          <th scope="col" className="py-2 pr-4">Kind</th>
          <th scope="col" className="py-2 pr-4">Last 24 hours</th>
          <th scope="col" className="py-2">Last 30 days</th>
        </tr>
      </thead>
      <tbody>
        {purposes.map((purpose) => (
          <tr key={purpose} className="border-b">
            <th scope="row" className="py-2 pr-4 font-normal">{purpose.replaceAll("_", " ")}</th>
            <td className="py-2 pr-4">{cell(day, purpose)}</td>
            <td className="py-2">{cell(month, purpose)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function Admin({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const admin = await requireAdmin();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q : "";
  const [totals, users] = await Promise.all([adminTotals(), adminUsers(search)]);

  return (
    <>
      <AppBar email={admin.email} links={SIGNED_IN_LINKS} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <h1 className="text-title font-semibold">Admin</h1>
        <dl className="flex flex-wrap gap-3">
          <Stat label="People" value={String(totals.users)} />
          <Stat label="With a paid plan" value={String(totals.paying)} />
          <Stat label="AI cost, last 24 hours" value={usd(total(totals.day))} />
          <Stat label="AI cost, last 30 days" value={usd(total(totals.month))} />
        </dl>
        <CostTable day={totals.day} month={totals.month} />

        <section aria-labelledby="people" className="flex flex-col gap-3">
          <h2 id="people" className="font-semibold">People</h2>
          <form role="search" className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <label htmlFor="q" className="text-sm">Email contains</label>
              <Input id="q" name="q" type="search" defaultValue={search} className="h-11" />
            </div>
            <Button type="submit" className="min-h-11">Find</Button>
          </form>
          <p className="text-sm text-muted-foreground">
            {search
              ? users.length === USER_LIST_SIZE
                ? `Showing the first ${USER_LIST_SIZE} matches.`
                : `${users.length} found.`
              : `The newest ${USER_LIST_SIZE} at most. Costs and tailorings are over 30 days.`}
          </p>
          {users.length === 0 ? <p>No one matches.</p> : null}
          <ul className="flex flex-col gap-2">
            {users.map((user) => {
              const { paid, listed, status } = planFrom(user, user.status);
              return (
                <li key={user.id} className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="mr-auto min-w-0 break-all font-semibold">{user.email}</h3>
                    <span
                      className={`rounded-md px-2 py-0.5 text-sm font-semibold ${paid ? "bg-success-soft text-success" : "bg-accent text-primary"}`}
                    >
                      {planLabel(status, listed)}
                      {status.paid && status.source === "CHECKOUT" ? ", through checkout" : ""}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Joined {formatDay(user.createdAt)}
                    {user.emailVerified ? "" : ", address not verified"} · {usd(user.costUsd30d)} ·{" "}
                    {user.tailorings30d} {user.tailorings30d === 1 ? "tailoring" : "tailorings"}
                  </p>
                  {user.emailVerified ? (
                    <AccessForms userId={user.id} email={user.email} grantedByHand={user.grantedByHand} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </>
  );
}

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={SIGNED_IN_LINKS} />
          <PlaceholderRows />
        </>
      }
    >
      <Admin searchParams={searchParams} />
    </Suspense>
  );
}
