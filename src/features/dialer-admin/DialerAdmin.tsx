import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Download, RefreshCw, Trash2, Upload } from "lucide-react";
import {
  dialerAdminApi,
  type AgentAccount,
  type BrandWithSettings,
  type CallerIdNumber,
  type DialerBatch,
  type DialerSettings,
  type Overview,
  type Recording,
  type VoicemailRule,
} from "./_lib/dialerAdminApi";

function errMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message: string | string[] }).message;
    return Array.isArray(m) ? m.join(", ") : m;
  }
  return "Something went wrong.";
}

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const btn =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-500`;
const ghost = `${btn} border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800`;
const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const td = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";

function Section({ title, hint, children, actions }: { title: string; hint?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section
      data-testid={`section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <div className="flex-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-gray-100">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-slate-500 dark:text-gray-400">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Pill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        ok
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
          : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
      }`}
    >
      {children}
    </span>
  );
}

/**
 * Dialer admin (managers and admins — dialer.manage). Per-brand dialing switch
 * and settings, agents' VICIdial accounts, caller-ID numbers, the voicemail
 * library and its rules, and the dialer's health.
 */
export function DialerAdmin() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [agents, setAgents] = useState<AgentAccount[]>([]);
  const [numbers, setNumbers] = useState<CallerIdNumber[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [batches, setBatches] = useState<DialerBatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [o, a, n, r, b] = await Promise.all([
        dialerAdminApi.overview(),
        dialerAdminApi.agents(),
        dialerAdminApi.numbers(),
        dialerAdminApi.recordings(),
        dialerAdminApi.batches(20),
      ]);
      setOverview(o);
      setAgents(a.agents);
      setNumbers(n.numbers);
      setRecordings(r.recordings);
      setBatches(b.batches);
      setError(null);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = useCallback(
    async (fn: () => Promise<unknown>, done?: string) => {
      setError(null);
      try {
        await fn();
        if (done) setNotice(done);
        await load();
      } catch (err) {
        setError(errMessage(err));
      }
    },
    [load],
  );

  if (loading && !overview) {
    return <p className="p-6 text-sm text-slate-500 dark:text-gray-400">Loading dialer settings…</p>;
  }

  return (
    <div className="min-h-full space-y-4 bg-slate-50 px-4 py-6 dark:bg-gray-950">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-xl font-bold text-slate-900 dark:text-gray-100">Predictive dialer</h1>
        <button type="button" className={ghost} onClick={load}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {(error || notice) && (
        <div
          data-testid="admin-message"
          data-kind={error ? "error" : "notice"}
          className={`rounded-lg px-3 py-2 text-sm ${
            error ? "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
          onClick={() => {
            setError(null);
            setNotice(null);
          }}
        >
          {error ?? notice}
        </div>
      )}

      {overview && <StatusSection o={overview} />}
      {overview && <BrandSettingsSection brands={overview.brands} act={act} />}
      <BatchesSection batches={batches} />
      <AgentsSection agents={agents} act={act} />
      {overview && <NumbersSection numbers={numbers} brands={overview.brands} act={act} />}
      {overview && (
        <RecordingsSection
          recordings={recordings}
          brands={overview.brands}
          agents={agents}
          storageConfigured={overview.storageConfigured}
          act={act}
          onError={setError}
        />
      )}
      {overview && <RulesSection brands={overview.brands} onError={setError} onNotice={setNotice} />}
    </div>
  );
}

// ── Status ──────────────────────────────────────────────────────────────────
function StatusSection({ o }: { o: Overview }) {
  const count = (rows: Array<{ n: number }>) => rows.reduce((a, r) => a + r.n, 0);
  return (
    <Section title="Status" hint="Mode and connections. Results sync every minute; the full day is re-checked nightly.">
      <div className="flex flex-wrap gap-2">
        <Pill ok={o.mode !== "off"}>Mode: {o.mode}</Pill>
        <Pill ok={o.missingConfig.length === 0}>{o.missingConfig.length ? `Missing: ${o.missingConfig.join(", ")}` : "API configured"}</Pill>
        <Pill ok={o.resultsSourceConfigured}>{o.resultsSourceConfigured ? "Results source connected" : "Results source not set"}</Pill>
        <Pill ok={o.webhooksConfigured}>{o.webhooksConfigured ? "Webhooks secured" : "Webhook secret / IPs not set"}</Pill>
        <Pill ok={o.storageConfigured}>{o.storageConfigured ? "Voicemail storage ready" : "Voicemail storage not set"}</Pill>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Last results sync" value={o.lastSync ? new Date(o.lastSync.at).toLocaleTimeString() : "never"} sub={o.lastSync ? `${o.lastSync.read} calls read, ${o.lastSync.errors} errors` : undefined} />
        <Stat label="Dialer calls today" value={String(count(o.health.callsToday))} sub={o.health.callsToday.map((r) => `${r.dialResult} ${r.n}`).join(" · ")} />
        <Stat label="Voicemails (24h)" value={String(count(o.health.voicemailLast24h))} sub={o.health.voicemailLast24h.map((r) => `${r.status.replace(/_/g, " ")} ${r.n}`).join(" · ")} />
        <Stat label="Agents dialing now" value={String(count(o.health.openSessions))} sub={o.health.openSessions.map((r) => `${r.brandCode} ${r.status} ${r.n}`).join(" · ")} />
        <Stat label="Recordings awaiting approval" value={String(o.health.recordingsPendingApproval)} />
        <Stat label="Numbers resting" value={String(o.health.numbersResting)} />
        <Stat label="Pushes (24h)" value={String(count(o.health.attemptsLast24h))} sub={o.health.attemptsLast24h.map((r) => `${r.status} ${r.n}`).join(" · ")} />
      </div>
    </Section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-gray-800">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">{label}</div>
      <div className="mt-1 text-lg font-bold text-slate-900 dark:text-gray-100">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{sub}</div>}
    </div>
  );
}

// ── Brand settings ──────────────────────────────────────────────────────────
function BrandSettingsSection({ brands, act }: { brands: BrandWithSettings[]; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  return (
    <Section
      title="Brands"
      hint="Dialing stays off for a brand until it is switched on here. Calling hours are each lead's own local time."
    >
      <div className="space-y-3">
        {brands.filter((b) => b.isActive).map((b) => (
          <BrandSettingsRow key={b.id} brand={b} act={act} />
        ))}
      </div>
    </Section>
  );
}

function BrandSettingsRow({ brand, act }: { brand: BrandWithSettings; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  const [s, setS] = useState<DialerSettings>(brand.settings);
  useEffect(() => setS(brand.settings), [brand.settings]);
  const set = <K extends keyof DialerSettings>(k: K, v: DialerSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const field = (label: string, el: ReactNode) => (
    <label className="block text-xs font-semibold text-slate-600 dark:text-gray-300">
      {label}
      <div className="mt-1">{el}</div>
    </label>
  );
  return (
    <div data-testid={`brand-row-${brand.code}`} className="rounded-lg border border-slate-200 p-3 dark:border-gray-800">
      <div className="mb-2 flex items-center gap-3">
        <span className="font-bold uppercase text-slate-900 dark:text-gray-100">{brand.code}</span>
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-gray-200">
          <input type="checkbox" data-testid={`brand-${brand.code}-enabled`} checked={s.enabled} onChange={(e) => set("enabled", e.target.checked)} />
          Dialing on
        </label>
        <button
          type="button"
          className={`${primary} ml-auto`}
          data-testid={`brand-${brand.code}-save`}
          onClick={() =>
            act(async () => {
              const res = await dialerAdminApi.updateSettings(brand.code, s);
              // Saved in Sidago either way; say so if VICIdial's campaign could not be updated.
              if (res.warning) throw new Error(res.warning);
            }, `${brand.code} saved`)
          }
        >
          Save
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {field("VICIdial campaign", <input data-testid={`brand-${brand.code}-campaign`} className={input} value={s.campaignId} onChange={(e) => set("campaignId", e.target.value)} />)}
        {field("VICIdial list ID", <input data-testid={`brand-${brand.code}-list`} className={input} value={s.listId} onChange={(e) => set("listId", e.target.value)} />)}
        {field("Leads queued per Ready agent", <input type="number" min={1} max={50} className={input} value={s.leadsPerReadyAgent} onChange={(e) => set("leadsPerReadyAgent", Number(e.target.value))} />)}
        {field("Voicemails per contact (cap)", <input type="number" min={0} max={20} className={input} value={s.voicemailCapPerContact} onChange={(e) => set("voicemailCapPerContact", Number(e.target.value))} />)}
        {field("Calling from (local)", <input type="time" data-testid={`brand-${brand.code}-window-start`} className={input} value={s.callingWindowStart} onChange={(e) => set("callingWindowStart", e.target.value)} />)}
        {field("Calling until (local)", <input type="time" data-testid={`brand-${brand.code}-window-end`} className={input} value={s.callingWindowEnd} onChange={(e) => set("callingWindowEnd", e.target.value)} />)}
        {field("Retry a dropped call after (min)", <input type="number" min={5} data-testid={`brand-${brand.code}-retry`} className={input} value={s.abandonedCooldownMinutes} onChange={(e) => set("abandonedCooldownMinutes", Number(e.target.value))} />)}
      </div>
      <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-gray-800/60">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">Pacing (sent to the VICIdial campaign)</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {field("Most lines per free agent", <input type="number" min={1} max={10} step={0.5} data-testid={`brand-${brand.code}-max-lines`} className={input} value={s.maxLinesPerAgent} onChange={(e) => set("maxLinesPerAgent", Number(e.target.value))} />)}
          {field("Ring time before giving up (s)", <input type="number" min={15} max={60} data-testid={`brand-${brand.code}-ring`} className={input} value={s.ringSeconds} onChange={(e) => set("ringSeconds", Number(e.target.value))} />)}
          {field("Most leads per agent per day (0 = no limit)", <input type="number" min={0} max={5000} data-testid={`brand-${brand.code}-daily-cap`} className={input} value={s.dailyLeadsPerAgent ?? 0} onChange={(e) => set("dailyLeadsPerAgent", Number(e.target.value))} />)}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
          The dialer rings several leads at once for each free agent, because most calls are not answered. VICIdial
          adjusts how many by itself from the live answer rate, never above the number set here, and slows down before
          dropped calls (answered with no agent free) pass 2.5% of calls. It rings them at the same moment: there is no
          gap between leads. Whoever answers first goes to a free agent. Ring time should be long enough for voicemail
          to pick up (about 26 seconds).
        </p>
      </div>
    </div>
  );
}

// ── Agents ──────────────────────────────────────────────────────────────────
function AgentsSection({ agents, act }: { agents: AgentAccount[]; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  return (
    <Section
      title="Agents"
      hint="Each agent's VICIdial user and WebRTC phone. Passwords are stored encrypted and only sent to the agent's own browser when they start dialing."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Agent</th>
              <th className={th}>VICIdial user</th>
              <th className={th}>Password</th>
              <th className={th}>Phone login</th>
              <th className={th}>Phone password</th>
              <th className={th}>Active</th>
              <th className={th}></th>
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <AgentRow key={a.userId} agent={a} act={act} />
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function AgentRow({ agent, act }: { agent: AgentAccount; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  const [vu, setVu] = useState(agent.vicidialUser ?? "");
  const [vp, setVp] = useState("");
  const [pl, setPl] = useState(agent.phoneLogin ?? "");
  const [pp, setPp] = useState("");
  const [active, setActive] = useState(agent.isActive ?? true);
  const linked = Boolean(agent.vicidialUser);
  return (
    <tr className="border-b border-slate-100 dark:border-gray-800">
      <td className={td}>
        <div className="font-semibold">{agent.fullName}</div>
        <div className="text-xs text-slate-500 dark:text-gray-400">{agent.slug} · {agent.brandCodes}</div>
      </td>
      <td className={td}><input className={input} autoComplete="off" value={vu} onChange={(e) => setVu(e.target.value)} placeholder="e.g. 1001" /></td>
      <td className={td}><input type="password" autoComplete="new-password" className={input} value={vp} onChange={(e) => setVp(e.target.value)} placeholder={linked ? "unchanged" : "required"} /></td>
      <td className={td}><input className={input} autoComplete="off" value={pl} onChange={(e) => setPl(e.target.value)} placeholder="e.g. 8001" /></td>
      <td className={td}><input type="password" autoComplete="new-password" className={input} value={pp} onChange={(e) => setPp(e.target.value)} placeholder={linked ? "unchanged" : "required"} /></td>
      <td className={td}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /></td>
      <td className={td}>
        <button
          type="button"
          className={primary}
          disabled={!vu || !pl}
          onClick={() =>
            act(
              () =>
                dialerAdminApi.upsertAgent({
                  userId: agent.userId,
                  vicidialUser: vu,
                  vicidialPass: vp || undefined,
                  phoneLogin: pl,
                  phonePass: pp || undefined,
                  isActive: active,
                }),
              `${agent.fullName} linked`,
            )
          }
        >
          {linked ? "Save" : "Link"}
        </button>
      </td>
    </tr>
  );
}

// ── Caller-ID numbers ───────────────────────────────────────────────────────
function NumbersSection({ numbers, brands, act }: { numbers: CallerIdNumber[]; brands: BrandWithSettings[]; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  const [brandCode, setBrandCode] = useState(brands[0]?.code ?? "");
  const [number, setNumber] = useState("");
  const [cap, setCap] = useState(150);
  return (
    <Section
      title="Caller-ID numbers"
      hint="Numbers the dialer shows, rotated per brand under a daily cap. A number answered far less than its brand's others is rested for 48 hours automatically."
    >
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <select className={`${input} w-36`} value={brandCode} onChange={(e) => setBrandCode(e.target.value)}>
          {brands.map((b) => <option key={b.id} value={b.code}>{b.code}</option>)}
        </select>
        <input className={`${input} w-44`} value={number} onChange={(e) => setNumber(e.target.value)} placeholder="10-digit number" />
        <input type="number" className={`${input} w-28`} value={cap} onChange={(e) => setCap(Number(e.target.value))} title="Daily cap" />
        <button
          type="button"
          className={primary}
          disabled={!number}
          onClick={() => act(async () => { await dialerAdminApi.createNumber({ brandCode, number, dailyCap: cap }); setNumber(""); }, "Number added")}
        >
          Add number
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Brand</th><th className={th}>Number</th><th className={th}>Status</th>
              <th className={th}>Registered</th><th className={th}>Used today / cap</th><th className={th}></th>
            </tr>
          </thead>
          <tbody>
            {numbers.map((n) => (
              <tr key={n.id} className="border-b border-slate-100 dark:border-gray-800">
                <td className={td}>{n.brandCode}</td>
                <td className={td}>{n.number}</td>
                <td className={td}>
                  {n.status}
                  {n.restUntil && n.status === "resting" && <div className="text-xs text-slate-500">until {new Date(n.restUntil).toLocaleString()}</div>}
                </td>
                <td className={td}>
                  <input type="checkbox" checked={n.registered} onChange={(e) => act(() => dialerAdminApi.updateNumber(n.id, { registered: e.target.checked }))} />
                </td>
                <td className={td}>{n.usedToday} / {n.dailyCap}</td>
                <td className={td}>
                  <select className={`${input} w-32`} value={n.status} onChange={(e) => act(() => dialerAdminApi.updateNumber(n.id, { status: e.target.value as CallerIdNumber["status"] }))}>
                    <option value="active">active</option>
                    <option value="resting">resting</option>
                    <option value="retired">retired</option>
                  </select>
                </td>
              </tr>
            ))}
            {numbers.length === 0 && (
              <tr><td className={td} colSpan={6}>No numbers yet. Without numbers, VICIdial uses the campaign's default caller ID.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

// ── Voicemail recordings ────────────────────────────────────────────────────
function RecordingsSection({
  recordings,
  brands,
  agents,
  storageConfigured,
  act,
  onError,
}: {
  recordings: Recording[];
  brands: BrandWithSettings[];
  agents: AgentAccount[];
  storageConfigured: boolean;
  act: (fn: () => Promise<unknown>, done?: string) => Promise<void>;
  onError: (m: string) => void;
}) {
  const [brandCode, setBrandCode] = useState(brands[0]?.code ?? "");
  const [agentUserId, setAgentUserId] = useState("");
  const [category, setCategory] = useState<"cold" | "non_cold">("cold");
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const brandAgents = useMemo(
    () => agents.filter((a) => (a.brandCodes ?? "").split(", ").includes(brandCode)),
    [agents, brandCode],
  );

  const upload = () =>
    act(async () => {
      if (!file) return;
      const form = new FormData();
      form.append("file", file);
      form.append("brandCode", brandCode);
      form.append("category", category);
      if (agentUserId) form.append("agentUserId", agentUserId);
      if (label) form.append("label", label);
      await dialerAdminApi.uploadRecording(form);
      setFile(null);
      setLabel("");
    }, "Recording uploaded — approve it, then copy it into VICIdial and mark it loaded");

  return (
    <Section
      title="Voicemail recordings"
      hint="Each agent's recorded voicemails, tagged cold or non-cold. A recording is only played once it is approved AND loaded in VICIdial's audio store (download it, upload it there under the VICIdial file name, then tick Loaded). Format: WAV, 8000 Hz, mono, 16-bit."
    >
      {!storageConfigured && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Voicemail storage is not configured (VOICEMAIL_STORAGE_URL / VOICEMAIL_STORAGE_KEY), so uploads are disabled.
        </p>
      )}
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <select className={`${input} w-32`} value={brandCode} onChange={(e) => { setBrandCode(e.target.value); setAgentUserId(""); }}>
          {brands.map((b) => <option key={b.id} value={b.code}>{b.code}</option>)}
        </select>
        <select className={`${input} w-48`} value={agentUserId} onChange={(e) => setAgentUserId(e.target.value)}>
          <option value="">Brand pool (no agent)</option>
          {brandAgents.map((a) => <option key={a.userId} value={a.userId}>{a.fullName}</option>)}
        </select>
        <select className={`${input} w-36`} value={category} onChange={(e) => setCategory(e.target.value as "cold" | "non_cold")}>
          <option value="cold">Cold</option>
          <option value="non_cold">Non-cold</option>
        </select>
        <input className={`${input} w-48`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" />
        <input
          type="file"
          accept=".wav,audio/wav"
          className="text-sm"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (f && f.size > 10 * 1024 * 1024) { onError("The file is over 10 MB."); return; }
            setFile(f);
          }}
        />
        <button type="button" className={primary} disabled={!file || !storageConfigured} onClick={upload}>
          <Upload className="h-4 w-4" /> Upload
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Brand / agent</th><th className={th}>Category</th><th className={th}>VICIdial file</th>
              <th className={th}>Length</th><th className={th}>Status</th><th className={th}>Loaded in VICIdial</th><th className={th}></th>
            </tr>
          </thead>
          <tbody>
            {recordings.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 dark:border-gray-800">
                <td className={td}>
                  <div className="font-semibold uppercase">{r.brandCode}</div>
                  <div className="text-xs text-slate-500 dark:text-gray-400">{r.agentName ?? "Brand pool"}{r.label ? ` · ${r.label}` : ""}</div>
                </td>
                <td className={td}>{r.category === "non_cold" ? "Non-cold" : "Cold"}</td>
                <td className={`${td} font-mono text-xs`}>{r.vicidialFile}</td>
                <td className={td}>{r.durationSeconds ? `${Number(r.durationSeconds).toFixed(1)}s` : "—"}</td>
                <td className={td}>{r.status}</td>
                <td className={td}>
                  <input type="checkbox" checked={Boolean(r.loadedInVicidialAt)} onChange={(e) => act(() => dialerAdminApi.setRecordingLoaded(r.id, e.target.checked))} />
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <div className="flex flex-wrap gap-1">
                    {r.status !== "approved" && (
                      <button type="button" className={`${btn} bg-emerald-600 text-xs text-white`} onClick={() => act(() => dialerAdminApi.setRecordingStatus(r.id, "approved"), "Approved")}>Approve</button>
                    )}
                    {r.status === "pending" && (
                      <button type="button" className={`${ghost} text-xs`} onClick={() => act(() => dialerAdminApi.setRecordingStatus(r.id, "rejected"))}>Reject</button>
                    )}
                    {r.status === "approved" && (
                      <button type="button" className={`${ghost} text-xs`} onClick={() => act(() => dialerAdminApi.setRecordingStatus(r.id, "retired"))}>Retire</button>
                    )}
                    <button type="button" className={`${ghost} text-xs`} onClick={() => dialerAdminApi.downloadRecording(r).catch((e) => onError(errMessage(e)))}>
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {recordings.length === 0 && (
              <tr><td className={td} colSpan={7}>No recordings yet. Until there are some, machines get no message (and it shows as a skipped drop).</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

// ── Voicemail rules ─────────────────────────────────────────────────────────
function RulesSection({ brands, onError, onNotice }: { brands: BrandWithSettings[]; onError: (m: string) => void; onNotice: (m: string) => void }) {
  const [brandCode, setBrandCode] = useState(brands[0]?.code ?? "");
  const [rules, setRules] = useState<VoicemailRule[]>([]);

  useEffect(() => {
    if (!brandCode) return;
    dialerAdminApi.rules(brandCode).then((r) => setRules(r.rules)).catch((e) => onError(errMessage(e)));
  }, [brandCode, onError]);

  const move = (i: number, d: -1 | 1) =>
    setRules((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const update = (i: number, patch: Partial<VoicemailRule>) =>
    setRules((prev) => prev.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  return (
    <Section
      title="Voicemail rules"
      hint="When a machine answers, rules are checked top to bottom and the first match picks the pool. 'Established contact' means a past Interested, Interested Again, Call Lead Back or Contract Closed."
      actions={
        <select className={`${input} w-36`} value={brandCode} onChange={(e) => setBrandCode(e.target.value)}>
          {brands.map((b) => <option key={b.id} value={b.code}>{b.code}</option>)}
        </select>
      }
    >
      <div className="space-y-2">
        {rules.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 dark:border-gray-800">
            <span className="w-6 text-center text-sm font-bold text-slate-500">{i + 1}</span>
            <span className="text-sm text-slate-600 dark:text-gray-300">If</span>
            <select className={`${input} w-52`} value={r.condition} onChange={(e) => update(i, { condition: e.target.value as VoicemailRule["condition"] })}>
              <option value="established_contact">established contact</option>
              <option value="always">anything else</option>
            </select>
            <span className="text-sm text-slate-600 dark:text-gray-300">use</span>
            <select className={`${input} w-36`} value={r.category} onChange={(e) => update(i, { category: e.target.value as VoicemailRule["category"] })}>
              <option value="non_cold">non-cold</option>
              <option value="cold">cold</option>
            </select>
            <label className="ml-2 inline-flex items-center gap-1 text-sm text-slate-600 dark:text-gray-300">
              <input type="checkbox" checked={r.isActive} onChange={(e) => update(i, { isActive: e.target.checked })} /> active
            </label>
            <div className="ml-auto flex gap-1">
              <button type="button" className={ghost} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className={ghost} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" className={ghost} onClick={() => setRules((p) => p.filter((_, k) => k !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className={ghost} onClick={() => setRules((p) => [...p, { condition: "always", category: "cold", isActive: true }])}>Add rule</button>
        <button
          type="button"
          className={primary}
          onClick={() =>
            dialerAdminApi
              .replaceRules(brandCode, rules)
              .then((r) => {
                const res = r as { rules: VoicemailRule[] };
                setRules(res.rules);
                onNotice(`${brandCode} rules saved`);
              })
              .catch((e) => onError(errMessage(e)))
          }
        >
          Save rules
        </button>
      </div>
    </Section>
  );
}

// ── Batches ─────────────────────────────────────────────────────────────────
const SKIP_TEXT: Record<string, string> = {
  outside_window: "outside calling hours",
  cooling_down: "waiting after a dropped call",
  company_already_in_dialer: "company already in the dialer",
  daily_cap_reached: "agent reached today's lead limit",
  company_held_for_retry: "company held for a retry",
  already_in_dialer: "already in the dialer",
  not_general: "not General (Hot, Fix, DNC…)",
  has_extension: "number has an extension",
  undialable_number: "no 10-digit number",
  no_caller_id: "no caller ID free",
  duplicate: "already being dialled",
  agent_stopped: "agent stopped while sending (taken back)",
};

function BatchesSection({ batches }: { batches: DialerBatch[] }) {
  return (
    <Section
      title="Recent batches"
      hint="Each time leads are sent to the dialer they go as one numbered batch: how many went in, why others were held back, and what has happened to them so far. In the database: dialer_batches, and dialer_attempts.batch_id."
    >
      {batches.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-gray-400">No batches yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Batch</th>
                <th className={th}>Sent</th>
                <th className={th}>Brand</th>
                <th className={th}>Agents ready</th>
                <th className={th}>Leads</th>
                <th className={th}>Held back</th>
                <th className={th}>What happened</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => {
                const held = Object.entries(b.skipped ?? {}).filter(([why, n]) => n > 0 && why !== "already_in_dialer" && why !== "not_general");
                const results = [
                  b.connected ? `${b.connected} answered` : null,
                  b.noAnswer ? `${b.noAnswer} no answer` : null,
                  b.machine ? `${b.machine} machine` : null,
                  b.invalid ? `${b.invalid} bad number` : null,
                  b.abandoned ? `${b.abandoned} dropped` : null,
                  b.networkFailed ? `${b.networkFailed} network failure` : null,
                  b.stillDialing ? `${b.stillDialing} still waiting` : null,
                ].filter(Boolean);
                return (
                  <tr key={b.batchNo} data-testid="batch-row" data-batch-no={b.batchNo} data-brand={b.brandCode} className="border-t border-slate-100 dark:border-gray-800">
                    <td className={`${td} font-semibold`}>#{b.batchNo}</td>
                    <td className={td}>
                      {new Date(b.createdAt).toLocaleString()}
                      <span className="block text-xs text-slate-500">{b.trigger === "manual" ? "Fill now (staging)" : "every-minute job"}</span>
                    </td>
                    <td className={td}>{b.brandCode.toUpperCase()}</td>
                    <td className={td}>{b.readyAgents}</td>
                    <td className={td}>
                      {b.pushed} sent
                      {b.removed > 0 ? `, ${b.removed} taken back` : ""}
                      {b.failed > 0 ? `, ${b.failed} failed` : ""}
                    </td>
                    <td className={`${td} text-xs`}>{held.length ? held.map(([why, n]) => `${n} ${SKIP_TEXT[why] ?? why}`).join(", ") : "—"}</td>
                    <td className={`${td} text-xs`}>{results.length ? results.join(", ") : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
