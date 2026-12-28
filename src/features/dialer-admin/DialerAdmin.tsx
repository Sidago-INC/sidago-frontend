import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CircleCheck, Clock, Download, Loader2, RefreshCw, Trash2, TriangleAlert, Upload } from "lucide-react";
import {
  dialerAdminApi,
  type AgentAccount,
  type BrandWithSettings,
  type CallerIdNumber,
  type DialerBatch,
  type DialerSettings,
  type Overview,
  type Recording,
  type RecordingCheckRow,
  type RecordingDialerState,
  type VoicemailCheckReport,
  type VoicemailRule,
} from "./_lib/dialerAdminApi";
import { NEEDED_FORMAT, prepareRecording, type PreparedRecording } from "./_lib/wavConvert";
import { Pill, Section, Stat, btn, errMessage, ghost, input, primary, td, th } from "./_components/adminUi";
import { LiveSection } from "./_components/LiveSection";
import { UndialableLeadsSection } from "./_components/UndialableLeadsSection";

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

      <LiveSection />
      {overview && <StatusSection o={overview} />}
      {overview && <BrandSettingsSection ringbaba={overview.mode === "ringbaba"} brands={overview.brands} act={act} />}
      <BatchesSection batches={batches} />
      {overview && <UndialableLeadsSection brands={overview.brands.filter((b) => b.isActive)} />}
      {overview?.mode === "ringbaba" ? <RingbabaAgentsSection agents={agents} /> : <AgentsSection agents={agents} act={act} />}
      {overview && <NumbersSection ringbaba={overview.mode === "ringbaba"} numbers={numbers} brands={overview.brands} act={act} />}
      {overview && (
        <RecordingsSection
          ringbaba={overview.mode === "ringbaba"}
          recordings={recordings}
          brands={overview.brands}
          agents={agents}
          storageConfigured={overview.storageConfigured}
          autoload={Boolean(overview.voicemailAutoload)}
          lastCheck={overview.voicemailCheck ?? null}
          act={act}
          onError={setError}
          onNotice={setNotice}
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
      {o.testPhonesOnly && (
        <p data-testid="test-phones-note" className="mt-3 flex items-start gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm font-medium text-orange-900 dark:bg-orange-950/40 dark:text-orange-100">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Staging: only the test phones are dialed. Every number the dialer calls is replaced by one of them
            {o.testPhones && o.testPhones.length > 0 ? ` (${o.testPhones.join(", ")})` : ""}. No lead's own number rings.
          </span>
        </p>
      )}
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

// ── Brand settings ──────────────────────────────────────────────────────────
function BrandSettingsSection({ brands, act, ringbaba }: { ringbaba: boolean; brands: BrandWithSettings[]; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  return (
    <Section
      title="Brands"
      hint="Dialing stays off for a brand until it is switched on here. Calling hours are each lead's own local time."
    >
      <div className="space-y-3">
        {brands.filter((b) => b.isActive).map((b) => (
          <BrandSettingsRow key={b.id} brand={b} act={act} ringbaba={ringbaba} />
        ))}
      </div>
    </Section>
  );
}

const STOPPED: Record<string, string> = {
  too_many_dropped: "too many people answered and got no agent",
  too_many_short: "too many calls ended within 6 seconds",
  too_many_refused: "RingBABA refused too many numbers (for example do-not-call)",
};

function BrandSettingsRow({ brand, act, ringbaba }: { ringbaba: boolean; brand: BrandWithSettings; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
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
        {field(ringbaba ? "RingBABA campaign name" : "VICIdial campaign", <input data-testid={`brand-${brand.code}-campaign`} className={input} value={s.campaignId} onChange={(e) => set("campaignId", e.target.value)} />)}
        {!ringbaba && field("VICIdial list ID", <input data-testid={`brand-${brand.code}-list`} className={input} value={s.listId} onChange={(e) => set("listId", e.target.value)} />)}
        {field(
          "Leads kept in the dialer per ready agent (0 = set automatically from lines per agent)",
          <input type="number" min={0} max={50} step={1} data-testid={`brand-${brand.code}-leads-per-agent`} className={input} value={s.leadsPerReadyAgent} onChange={(e) => set("leadsPerReadyAgent", Number(e.target.value))} />,
        )}
        {field("Voicemails per contact (cap)", <input type="number" min={0} max={20} className={input} value={s.voicemailCapPerContact} onChange={(e) => set("voicemailCapPerContact", Number(e.target.value))} />)}
        {field("Calling from (local)", <input type="time" data-testid={`brand-${brand.code}-window-start`} className={input} value={s.callingWindowStart} onChange={(e) => set("callingWindowStart", e.target.value)} />)}
        {field("Calling until (local)", <input type="time" data-testid={`brand-${brand.code}-window-end`} className={input} value={s.callingWindowEnd} onChange={(e) => set("callingWindowEnd", e.target.value)} />)}
        {field("Retry a dropped call after (min)", <input type="number" min={5} data-testid={`brand-${brand.code}-retry`} className={input} value={s.abandonedCooldownMinutes} onChange={(e) => set("abandonedCooldownMinutes", Number(e.target.value))} />)}
      </div>
      {ringbaba && brand.protection && (
        <div
          data-testid={`brand-${brand.code}-protection`}
          className={`mt-3 rounded-lg p-3 text-sm ${
            brand.protection.stop
              ? "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"
              : "bg-slate-50 text-slate-700 dark:bg-gray-800/60 dark:text-gray-200"
          }`}
        >
          <p>
            <b>Calls today: {brand.protection.callsToday} of {brand.protection.callsPerDay}.</b>{" "}
            {brand.protection.stop ? `Stopped until tomorrow: ${STOPPED[brand.protection.stop]}.` : "No safety stop."}
          </p>
          <p className="mt-1 text-xs">
            A new number makes at most 20 calls a day on its first 3 days, 30 on the next 4 and 50 on the next 7, then up to
            its own limit, never above 100.
          </p>
          <div className="mt-2 max-w-52">
            {field("Most calls for this brand per day", <input type="number" min={1} max={5000} data-testid={`brand-${brand.code}-brand-cap`} className={input} value={s.dailyCallsPerBrand ?? 150} onChange={(e) => set("dailyCallsPerBrand", Number(e.target.value))} />)}
          </div>
        </div>
      )}
      <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-gray-800/60">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">Pacing (sent to the {ringbaba ? "RingBABA" : "VICIdial"} campaign)</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {field("Most lines per free agent", <input type="number" min={1} max={10} step={0.5} data-testid={`brand-${brand.code}-max-lines`} className={input} value={s.maxLinesPerAgent} onChange={(e) => set("maxLinesPerAgent", Number(e.target.value))} />)}
          {field("Ring time before giving up (s)", <input type="number" min={15} max={60} data-testid={`brand-${brand.code}-ring`} className={input} value={s.ringSeconds} onChange={(e) => set("ringSeconds", Number(e.target.value))} />)}
          {field("Most leads per agent per day (0 = no limit)", <input type="number" min={0} max={5000} data-testid={`brand-${brand.code}-daily-cap`} className={input} value={s.dailyLeadsPerAgent ?? 0} onChange={(e) => set("dailyLeadsPerAgent", Number(e.target.value))} />)}
          {brand.settings.droppedCallLimitPercent !== undefined &&
            field(
              "Dropped-call limit shown in the live view (%)",
              <input type="number" min={0.1} max={50} step={0.1} data-testid={`brand-${brand.code}-dropped-limit`} className={input} value={s.droppedCallLimitPercent ?? 2.5} onChange={(e) => set("droppedCallLimitPercent", Number(e.target.value))} />,
            )}
        </div>
        {ringbaba ? (
          <div className="mt-3 space-y-2 text-xs text-slate-500 dark:text-gray-400">
            <p>
              RingBABA rings up to this many people at once for each agent, also when only one agent is dialing. If two
              people answer together, one of them is hung up on, so lower the number if dropped calls go up.
            </p>
            <p>
              Dialing stops for the brand until the next day when dropped calls (answered with no agent free) pass this limit
              or 2%, whichever is lower, once there are at least 3. Ring time should be long enough for voicemail to pick up
              (about 26 seconds).
            </p>
          </div>
        ) : (
          <>
            {brand.settings.gentleSingleAgent !== undefined && (
              <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  data-testid={`brand-${brand.code}-gentle`}
                  checked={Boolean(s.gentleSingleAgent)}
                  onChange={(e) => set("gentleSingleAgent", e.target.checked)}
                />
                <span>
                  <b>Gentler dialing with one agent.</b> While only one agent is dialing, the dialer rings one line at a time
                  for them, so two people cannot answer at once and one be hung up on. It goes back to the lines set above as
                  soon as a second agent is ready.
                </span>
              </label>
            )}
            <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
              Leads kept per agent at 0 lets the dialer decide from the lines per agent, so a change to the lines needs no
              second change here. The dropped-call limit only decides when the live view says "over the limit"; the limit
              the dialer itself keeps to is set on the VICIdial campaign, so keep the two equal.
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
              The dialer rings several leads at once for each free agent, because most calls are not answered. VICIdial
              adjusts how many by itself from the live answer rate, never above the number set here, and slows down before
              dropped calls (answered with no agent free) pass 2.5% of calls. It rings them at the same moment: there is no
              gap between leads. Whoever answers first goes to a free agent. Ring time should be long enough for voicemail
              to pick up (about 26 seconds).
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ── Agents ──────────────────────────────────────────────────────────────────
/** RingBABA has no logins to store: it knows an agent by their Sidago user id, set in RingBABA. */
function RingbabaAgentsSection({ agents }: { agents: AgentAccount[] }) {
  return (
    <Section
      title="Agents"
      hint="No password is stored here: an agent's phone signs in by itself when they start dialing. In RingBABA, each agent who dials needs their user ID below as external ID, and a group of their own with the name shown."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px]" data-testid="ringbaba-agents">
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Agent</th>
              <th className={th}>User ID (RingBABA external ID)</th>
              <th className={th}>RingBABA group name</th>
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.userId} className="border-b border-slate-100 dark:border-gray-800">
                <td className={td}>
                  <div className="font-semibold">{a.fullName}</div>
                  <div className="text-xs text-slate-500 dark:text-gray-400">{a.slug} · {a.brandCodes}</div>
                </td>
                <td className={`${td} select-all font-mono text-xs`}>{a.userId}</td>
                <td className={`${td} select-all font-mono text-xs`}>sidago-{a.userId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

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
function NumbersSection({ numbers, brands, act, ringbaba }: { ringbaba: boolean; numbers: CallerIdNumber[]; brands: BrandWithSettings[]; act: (fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  const [brandCode, setBrandCode] = useState(brands[0]?.code ?? "");
  const [number, setNumber] = useState("");
  const [cap, setCap] = useState(ringbaba ? 100 : 150);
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
              <tr><td className={td} colSpan={6}>No numbers yet. {ringbaba ? "Without a number, no calls go out." : "Without numbers, VICIdial uses the campaign's default caller ID."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

// ── Voicemail recordings ────────────────────────────────────────────────────
// The backend takes up to 10 MB. The chosen file may be bigger than that (it
// is converted to a much smaller WAV first), but not without limit: the whole
// file is decoded in the browser's memory before its length can be checked.
// 25 MB covers a 2-minute message in any usual format (2 minutes of 48 kHz
// stereo WAV is 23 MB); a longer file could exhaust the tab's memory.
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

/** Where one approved recording stands in the dialer, in words, with an icon: never by colour alone. */
const DIALER_STATE: Record<RecordingDialerState, { label: string; detail: string; tone: "ok" | "wait" | "bad" }> = {
  loaded: { label: "In the dialer", detail: "The file is there and is played.", tone: "ok" },
  waiting: { label: "Just arrived", detail: "In the dialer's store; it is used in a couple of minutes.", tone: "wait" },
  missing: { label: "MISSING from the dialer", detail: "The file is not there. A machine that should get this message gets none.", tone: "bad" },
  incomplete: { label: "INCOMPLETE in the dialer", detail: "The file there is shorter than the recording. It is not used.", tone: "bad" },
  no_master_copy: { label: "MISSING, and no copy to send", detail: "Sidago has no stored copy of this recording. Upload it again.", tone: "bad" },
};

function DialerStateBadge({ row }: { row: RecordingCheckRow }) {
  const s = DIALER_STATE[row.state] ?? { label: row.state, detail: "", tone: "bad" as const };
  const Icon = s.tone === "ok" ? CircleCheck : s.tone === "wait" ? Clock : TriangleAlert;
  const tone =
    s.tone === "ok"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
      : s.tone === "wait"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
        : "bg-red-600 text-white";
  return (
    <div data-testid="recording-dialer-state" data-state={row.state}>
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}`}>
        <Icon aria-hidden="true" className="h-3.5 w-3.5" /> {s.label}
      </span>
      {s.detail && <div className="mt-1 max-w-[16rem] text-xs text-slate-500 dark:text-gray-400">{s.detail}</div>}
      {row.action === "uploaded" && <div className="mt-1 text-xs text-slate-500 dark:text-gray-400">Sent to the dialer by this check.</div>}
      {row.action === "upload_failed" && (
        <div className="mt-1 max-w-[16rem] text-xs font-semibold text-red-700 dark:text-red-300">Could not be sent to the dialer{row.error ? `: ${row.error}` : "."}</div>
      )}
    </div>
  );
}

function RecordingsSection({
  ringbaba,
  recordings,
  brands,
  agents,
  storageConfigured,
  autoload,
  lastCheck,
  act,
  onError,
  onNotice,
}: {
  ringbaba: boolean;
  recordings: Recording[];
  brands: BrandWithSettings[];
  agents: AgentAccount[];
  storageConfigured: boolean;
  /** Approved recordings are sent to the dialer automatically, and "loaded" is set by the check. */
  autoload: boolean;
  /** The last comparison with the dialer's files that the server holds. */
  lastCheck: VoicemailCheckReport | null;
  act: (fn: () => Promise<unknown>, done?: string) => Promise<void>;
  onError: (m: string) => void;
  onNotice: (m: string) => void;
}) {
  const [brandCode, setBrandCode] = useState(brands[0]?.code ?? "");
  const [agentUserId, setAgentUserId] = useState("");
  const [category, setCategory] = useState<"cold" | "non_cold">("cold");
  const [label, setLabel] = useState("");
  // The chosen file, and what will really be uploaded: the file itself when it
  // is already a correct WAV, otherwise the WAV it was converted to.
  const [file, setFile] = useState<File | null>(null);
  const [prepared, setPrepared] = useState<PreparedRecording | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  // Bumped after an upload, to empty the file picker.
  const [pickerKey, setPickerKey] = useState(0);
  const pickSeq = useRef(0);
  const [check, setCheck] = useState<VoicemailCheckReport | null>(lastCheck);
  const [checking, setChecking] = useState(false);
  useEffect(() => setCheck(lastCheck), [lastCheck]);
  const brandAgents = useMemo(
    () => agents.filter((a) => (a.brandCodes ?? "").split(", ").includes(brandCode)),
    [agents, brandCode],
  );

  const chooseFile = async (f: File | null) => {
    const seq = ++pickSeq.current;
    setFile(f);
    setPrepared(null);
    setFileError(null);
    if (!f) return;
    if (f.size > MAX_SOURCE_BYTES) {
      setFileError("That file is over 25 MB. Choose a shorter recording: a voicemail message is 2 minutes at most.");
      return;
    }
    setPreparing(true);
    try {
      const ready = await prepareRecording(f);
      if (seq !== pickSeq.current) return; // another file was chosen meanwhile
      if (ready.blob.size > MAX_UPLOAD_BYTES) throw new Error("The recording is over 10 MB.");
      setPrepared(ready);
    } catch (err) {
      if (seq !== pickSeq.current) return;
      setFileError(err instanceof Error ? err.message : errMessage(err));
    } finally {
      if (seq === pickSeq.current) setPreparing(false);
    }
  };

  const upload = () =>
    act(
      async () => {
        if (!prepared) return;
        const form = new FormData();
        form.append("file", prepared.blob, prepared.fileName);
        form.append("brandCode", brandCode);
        form.append("category", category);
        if (agentUserId) form.append("agentUserId", agentUserId);
        if (label) form.append("label", label);
        await dialerAdminApi.uploadRecording(form);
        setFile(null);
        setPrepared(null);
        setLabel("");
        setPickerKey((k) => k + 1);
      },
      autoload
        ? "Recording uploaded. Approve it and it is sent to the dialer automatically."
        : `Recording uploaded — approve it, then copy it into ${ringbaba ? "RingBABA" : "VICIdial"} and mark it loaded`,
    );

  const approve = async (r: Recording) => {
    // Approving and sending to the dialer are two steps. If only the second
    // fails the recording is still approved, so the list is reloaded either
    // way and the failure is reported afterwards.
    const sent: { error: string | null } = { error: null };
    await act(async () => {
      const res = await dialerAdminApi.setRecordingStatus(r.id, "approved");
      if (res.load && !res.load.ok) {
        sent.error = `Approved, but the file could not be sent to the dialer${res.load.error ? `: ${res.load.error}` : "."} Click Check now to try again.`;
      }
    }, autoload ? "Approved and sent to the dialer. It shows as in the dialer after the next check, in about three minutes." : "Approved");
    if (sent.error) onError(sent.error);
  };

  const checkNow = async () => {
    setChecking(true);
    try {
      const res = await dialerAdminApi.runRecordingsCheck();
      setCheck(res.check);
      // With automatic loading the check may have changed "loaded": reload the
      // list first (that clears the message line), then say what was found.
      if (res.autoload) await act(async () => undefined);
      if (res.check && !res.check.ok) onError(`The dialer's files could not be read: ${res.check.error ?? "no reason given"}`);
      else if (res.check) onNotice(`Checked: ${res.check.loaded} of ${res.check.approved} approved recordings are in the dialer.`);
    } catch (err) {
      onError(errMessage(err));
    } finally {
      setChecking(false);
    }
  };

  const checkRows = useMemo(() => {
    const rows: RecordingCheckRow[] = check?.ok ? check.recordings : [];
    return new Map<string, RecordingCheckRow>(rows.map((row): [string, RecordingCheckRow] => [row.id, row]));
  }, [check]);
  const approvedCount = recordings.filter((r) => r.status === "approved").length;

  return (
    <Section
      title="Voicemail recordings"
      hint={`Each agent's recorded voicemails, tagged cold or non-cold. A recording is only played once it is approved and really in the dialer. Choose any M4A, MP3 or WAV recording: it is converted here to what the dialer needs (${NEEDED_FORMAT}) before it is uploaded.`}
      actions={
        <button type="button" className={ghost} onClick={checkNow} disabled={checking} data-testid="recordings-check-now">
          {checking ? <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> : <RefreshCw aria-hidden="true" className="h-4 w-4" />}
          {checking ? "Checking…" : "Check now"}
        </button>
      }
    >
      {!storageConfigured && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Voicemail storage is not configured (VOICEMAIL_STORAGE_URL / VOICEMAIL_STORAGE_KEY), so uploads are disabled.
        </p>
      )}

      {/* What the dialer really has, from the last check. */}
      <div data-testid="recordings-check" data-checked={check ? "yes" : "no"} className="mb-3 space-y-2">
        {!check && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-gray-800/60 dark:text-gray-300">
            Not checked yet: nobody has compared the approved recordings with the files in the dialer. Click <b>Check now</b>.
          </p>
        )}
        {check && !check.ok && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border-2 border-red-600 bg-red-50 px-3 py-2 text-sm font-medium text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The dialer&apos;s files could not be read at {new Date(check.at).toLocaleTimeString()}
              {check.error ? `: ${check.error}` : "."} It is not known which recordings are in the dialer.
            </span>
          </p>
        )}
        {check && check.ok && check.notInDialer > 0 && (
          <p role="alert" data-testid="recordings-missing" className="flex items-start gap-2 rounded-lg border-2 border-red-600 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {check.notInDialer} of {check.approved} approved {check.approved === 1 ? "recording is" : "recordings are"} NOT in the dialer. A machine
              that should get one of them gets no message. They are marked in the list below.
            </span>
          </p>
        )}
        {check && check.ok && (
          <p className="text-sm text-slate-600 dark:text-gray-300">
            Checked at {new Date(check.at).toLocaleString()}: {check.loaded} of {check.approved} approved{" "}
            {check.approved === 1 ? "recording is" : "recordings are"} in the dialer
            {check.waiting > 0 ? `, ${check.waiting} just arrived and will be used in a couple of minutes` : ""}.
          </p>
        )}
        <p className="text-xs text-slate-500 dark:text-gray-400">
          {autoload
            ? "Automatic loading is on: approving a recording sends its file to the dialer, and “in the dialer” is set and cleared by the check, never by hand."
            : `Automatic loading is off: after approving, copy the file into ${ringbaba ? "RingBABA" : "VICIdial"} under the file name in the list and tick Loaded. Check now tells you whether the file is really there; it changes nothing.`}
        </p>
      </div>

      <div className="mb-1 flex flex-wrap items-end gap-2">
        <select aria-label="Brand" className={`${input} w-32`} value={brandCode} onChange={(e) => { setBrandCode(e.target.value); setAgentUserId(""); }}>
          {brands.map((b) => <option key={b.id} value={b.code}>{b.code}</option>)}
        </select>
        <select aria-label="Agent" className={`${input} w-48`} value={agentUserId} onChange={(e) => setAgentUserId(e.target.value)}>
          <option value="">Brand pool (no agent)</option>
          {brandAgents.map((a) => <option key={a.userId} value={a.userId}>{a.fullName}</option>)}
        </select>
        <select aria-label="Category" className={`${input} w-36`} value={category} onChange={(e) => setCategory(e.target.value as "cold" | "non_cold")}>
          <option value="cold">Cold</option>
          <option value="non_cold">Non-cold</option>
        </select>
        <input aria-label="Label" className={`${input} w-48`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" />
        <input
          key={pickerKey}
          type="file"
          aria-label="Recording file"
          data-testid="recording-file"
          accept=".wav,.m4a,.mp3,.mp4,.aac,.ogg,.webm,audio/*"
          className="text-sm"
          onChange={(e) => void chooseFile(e.target.files?.[0] ?? null)}
        />
        <button type="button" className={primary} disabled={!prepared || preparing || !storageConfigured} onClick={upload} data-testid="recording-upload">
          <Upload className="h-4 w-4" /> Upload
        </button>
      </div>
      {/* What was read from the chosen file, before anything is uploaded. */}
      <div aria-live="polite" data-testid="recording-prepared" className="mb-3 min-h-5 text-sm">
        {preparing && file && (
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-gray-300">
            <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> Reading “{file.name}”…
          </span>
        )}
        {prepared && file && (
          <span className="inline-flex items-start gap-1.5 text-emerald-800 dark:text-emerald-200">
            <CircleCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Ready to upload: <b>{prepared.durationSeconds.toFixed(1)} seconds</b>.{" "}
              {prepared.converted
                ? `Converted from “${file.name}” to ${NEEDED_FORMAT}.`
                : `“${file.name}” is already ${NEEDED_FORMAT}, so it is uploaded as it is.`}
            </span>
          </span>
        )}
        {fileError && (
          <span role="alert" className="inline-flex items-start gap-1.5 font-medium text-red-700 dark:text-red-300">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{fileError}</span>
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Brand / agent</th><th className={th}>Category</th><th className={th}>{ringbaba ? "File name" : "VICIdial file"}</th>
              <th className={th}>Length</th><th className={th}>Status</th><th className={th}>In the dialer</th><th className={th}></th>
            </tr>
          </thead>
          <tbody>
            {recordings.map((r) => {
              const row = checkRows.get(r.id);
              const marked = Boolean(r.loadedInVicidialAt);
              const approved = r.status === "approved";
              const notThere = approved && row !== undefined && row.state !== "loaded" && row.state !== "waiting";
              return (
                <tr
                  key={r.id}
                  data-testid="recording-row"
                  data-status={r.status}
                  className={`border-b border-slate-100 dark:border-gray-800 ${notThere ? "bg-red-50/70 dark:bg-red-950/20" : ""}`}
                >
                  <td className={td}>
                    <div className="font-semibold uppercase">{r.brandCode}</div>
                    <div className="text-xs text-slate-500 dark:text-gray-400">{r.agentName ?? "Brand pool"}{r.label ? ` · ${r.label}` : ""}</div>
                  </td>
                  <td className={td}>{r.category === "non_cold" ? "Non-cold" : "Cold"}</td>
                  <td className={`${td} font-mono text-xs`}>{r.vicidialFile}</td>
                  <td className={td}>{r.durationSeconds ? `${Number(r.durationSeconds).toFixed(1)}s` : "—"}</td>
                  <td className={td}>{r.status}</td>
                  <td className={td}>
                    {approved && row && <DialerStateBadge row={row} />}
                    {approved && row && marked && row.state !== "loaded" && (
                      <div className="mt-1 max-w-[16rem] text-xs font-semibold text-red-700 dark:text-red-300">
                        Marked as loaded, but the file is not usable in the dialer.
                      </div>
                    )}
                    {approved && !row && (
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        Not checked{marked ? " · marked as loaded" : " · not marked as loaded"}
                      </div>
                    )}
                    {!approved && <span className="text-xs text-slate-500 dark:text-gray-400">Not approved: never played</span>}
                    {!autoload && (
                      <label className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-gray-300">
                        <input type="checkbox" checked={marked} onChange={(e) => act(() => dialerAdminApi.setRecordingLoaded(r.id, e.target.checked))} />
                        Loaded (ticked by hand)
                      </label>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    <div className="flex flex-wrap gap-1">
                      {r.status !== "approved" && (
                        <button type="button" className={`${btn} bg-emerald-600 text-xs text-white`} onClick={() => approve(r)}>Approve</button>
                      )}
                      {r.status === "pending" && (
                        <button type="button" className={`${ghost} text-xs`} onClick={() => act(() => dialerAdminApi.setRecordingStatus(r.id, "rejected"))}>Reject</button>
                      )}
                      {r.status === "approved" && (
                        <button type="button" className={`${ghost} text-xs`} onClick={() => act(() => dialerAdminApi.setRecordingStatus(r.id, "retired"))}>Retire</button>
                      )}
                      <button type="button" className={`${ghost} text-xs`} aria-label={`Download ${r.vicidialFile}.wav`} onClick={() => dialerAdminApi.downloadRecording(r).catch((e) => onError(errMessage(e)))}>
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {recordings.length === 0 && (
              <tr><td className={td} colSpan={7}>No recordings yet. Until there are some, machines get no message (and it shows as a skipped drop).</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {approvedCount === 0 && recordings.length > 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">No recording is approved yet, so machines get no message.</p>
      )}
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
  no_open_timezone: "no time zone inside calling hours",
  window_closing_soon: "calling hours about to close",
  send_failed_recently: "refused by the dialer a moment ago",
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
