import { useState } from "react";
import { getSupabase } from "@/lib/supabaseClient";

type Stats = {
  enabled: boolean;
  daily: number;
  budget: number;
  features: string[];
  requests: number;
  accounts: number;
  unresolved: number;
  drafts: number;
  cost: number;
  tokens: number;
  today: number;
  reports: number;
};
const features = [
  "customer",
  "business",
  "provider",
  "newBusiness",
  "newProvider",
  "photos",
  "catalog",
];
export default function AiAdmin() {
  const [stats, set] = useState<Stats>(),
    [busy, wait] = useState(false),
    [status, note] = useState("");
  async function sync(save?: Stats) {
    wait(true);
    note("");
    try {
      const { data, error } = await getSupabase().rpc(
        "ai_admin",
        save
          ? {
            p_config: {
              enabled: save.enabled,
              daily: save.daily,
              budget: save.budget,
              features: save.features,
            },
          }
          : {},
      );
      if (error || !data) throw Error("ADMIN");
      set(data as Stats);
      note(save ? "Saved" : "");
    } catch {
      note("Admin access or AI configuration unavailable.");
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="card page-pad"
      onToggle={(e) => {
        if (e.currentTarget.open && !stats) void sync();
      }}
    >
      <summary>STRYT AI · Usage and controls</summary>
      {stats && (
        <>
          <p>
            Month to date (IST) · ₹{(stats.cost / 100).toFixed(2)}{" "}
            estimated including reservations · {stats.tokens} tokens
          </p>
          <p>
            {stats.accounts} users · {stats.requests} requests · {stats.today}
            {" "}
            today · {stats.drafts} onboarding replies · {stats.unresolved}{" "}
            failed or pending · {stats.reports} reports (see Bugs)
          </p>
          {stats.cost >= stats.budget * 0.75 && (
            <strong role="alert">Budget warning</strong>
          )}
          <fieldset disabled={busy} className="col gap-8">
            <label>
              <input
                type="checkbox"
                checked={stats.enabled}
                onChange={(e) => set({ ...stats, enabled: e.target.checked })}
              />{" "}
              Enable STRYT AI
            </label>
            <label>
              Monthly estimate ceiling (₹){" "}
              <input
                type="number"
                min={0}
                max={2500}
                value={stats.budget / 100}
                onChange={(e) =>
                  set({
                    ...stats,
                    budget: Math.round(Number(e.target.value) * 100),
                  })}
              />
            </label>
            <label>
              Daily requests per account{" "}
              <input
                type="number"
                min={0}
                max={50}
                value={stats.daily}
                onChange={(e) =>
                  set({ ...stats, daily: Number(e.target.value) })}
              />
            </label>
            {features.map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={stats.features.includes(key)}
                  onChange={(e) =>
                    set({
                      ...stats,
                      features: e.target.checked
                        ? [...stats.features, key]
                        : stats.features.filter((x) => x !== key),
                    })}
                />{" "}
                {key}
              </label>
            ))}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void sync(stats)}
            >
              Save AI controls
            </button>
            <button type="button" className="chip" onClick={() => void sync()}>
              Refresh
            </button>
          </fieldset>
        </>
      )}
      <span role="status">{status}</span>
    </details>
  );
}
