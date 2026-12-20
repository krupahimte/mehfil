// /w/:weddingId — the Seating screen (#20: straight into Seating, full width).
// Load (POST /seating/state, #45) → Solve (draft) → inspect rules + trade-offs → drag households (validated in the
// browser, snap-back on a hard break, #21.2 / #51) → Approve (the server validates again and refuses stale plans) or
// set the draft aside → Add households (late RSVP / a new wedding's guest list, #50) → diff → Approve.
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useParams } from 'react-router';
import { AddGuide } from '../components/AddGuide';
import { Button } from '../components/Button';
import { DetailPanel } from '../components/DetailPanel';
import { DiffPanel } from '../components/DiffPanel';
import { Hall, HallLegend } from '../components/Hall';
import { HouseholdForm } from '../components/HouseholdForm';
import { GuestEditor } from '../components/GuestEditor';
import { ImportPanel } from '../components/ImportPanel';
import { Notice, type NoticeTone } from '../components/Notice';
import { RulePanel } from '../components/RulePanel';
import { Toast } from '../components/Toast';
import { TradeoffCard } from '../components/TradeoffCard';
import { ApiError, api, type WeddingState } from '../lib/api';
import { cn } from '../lib/cn';
import { describeEdit, editChanges, feudsOf } from '../lib/guestEdit';
import { infeasibleLines, refusalLines } from '../lib/refusal';
import { checklist, tradeoffs, warmFacts } from '../lib/rules';
import { type Assignment, type Guest, type GuestRef, type InfeasibilityReason, type SolveResult, type VenueTable, type Violation, validate } from '../lib/seating';
import { seatsByTable, units } from '../lib/seats';
import { mergedGuests, moveHousehold, validationRequest } from '../lib/working';

type Load = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'ready'; state: WeddingState };
interface Note {
  tone: NoticeTone;
  title: string;
  lines?: string[];
}
type View = 'all' | 'warm' | 'step-free' | 'apart' | 'moved';

const asApiError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e)));
const num = (v: string) => Number(v);

// Display-only details of the seeded demo wedding (DECISION #56): a constant in the app, not wedding data. The guest
// count next to it is live, so it stays true after a late RSVP is approved.
const DEMO_DETAILS: Readonly<Record<string, { couple: string; event: string; date: string }>> = {
  'W-DEMO': { couple: 'Priya Patil & Arjun Deshmukh', event: 'Reception', date: '28 Dec' },
};

// Drafts the family set aside (Reject writes nothing on the server, #40), remembered in this browser.
const dismissedKey = (w: string) => `mehfil:set-aside:${w}`;
// Version + creation time: version numbers restart after a reseed, so the number alone could hide a new draft.
const draftKey = (p: { planVersion: string; createdAt: string }) => `${p.planVersion}@${p.createdAt}`;
const readDismissed = (w: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(dismissedKey(w)) ?? '[]') as string[];
  } catch {
    return [];
  }
};

/** Where "Plan your own wedding" leads (#65): sign-up once it exists (G2), else the weddings list. */
export const OWN_WEDDING_PATH = '/weddings';

export function SeatingPage({ demo = false }: { demo?: boolean }) {
  const { weddingId: param = '' } = useParams();
  // #65 G1: /demo shows the Patil wedding read-only, with no account (POST /seating/demo).
  const weddingId = demo ? 'demo' : param;
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  const refresh = useCallback(async () => {
    const state = demo ? await api.demo() : await api.state(weddingId);
    setLoad({ kind: 'ready', state });
    return state;
  }, [weddingId, demo]);

  useEffect(() => {
    let live = true;
    setLoad({ kind: 'loading' });
    (demo ? api.demo() : api.state(weddingId)).then(
      (state) => live && setLoad({ kind: 'ready', state }),
      (e: unknown) => live && setLoad({ kind: 'error', error: asApiError(e) }),
    );
    return () => {
      live = false;
    };
  }, [weddingId, demo]);

  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Link to="/weddings" className="font-display text-2xl text-ink no-underline focus-visible:outline-2 focus-visible:outline-focus">
          Mehfil
        </Link>
        <nav className="flex items-center gap-5 text-sm">
          {/* #63: every wedding you're in, not just the demo (/ still opens the demo for the landing's links). */}
          <Link to="/weddings" className="text-ink-2 no-underline hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus">
            Your weddings
          </Link>
          {load.kind === 'ready' && !demo && (
            <a
              href="#how-to"
              onClick={() => {
                const d = document.getElementById('how-to') as HTMLDetailsElement | null;
                if (d) d.open = true;
              }}
              className="hidden text-ink-2 no-underline hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus sm:inline"
            >
              How to add guests
            </a>
          )}
          <Link to="/new" className="rounded-full px-4 py-2 text-ink no-underline shadow-[inset_0_0_0_1.5px_var(--color-ink-2)] hover:shadow-[inset_0_0_0_1.5px_var(--color-gold-line)] focus-visible:outline-2 focus-visible:outline-focus">
            Start a new wedding
          </Link>
        </nav>
      </header>

      {load.kind === 'loading' && <p className="py-24 text-center text-muted">Opening the wedding…</p>}
      {load.kind === 'error' && <LoadError error={load.error} />}
      {load.kind === 'ready' && <Ready key={weddingId} state={load.state} refresh={refresh} demo={demo} />}
    </div>
  );
}

function LoadError({ error }: { error: ApiError }) {
  const title = error.status === 403 ? 'This wedding isn’t yours to open.' : 'The wedding didn’t open.';
  const body = error.status === 403 ? 'You can only see weddings your family is a member of.' : error.message;
  return (
    <section className="rounded-[var(--radius-card)] bg-paper-2 p-8 shadow-[var(--shadow-card)]" role="alert">
      <h1 className="text-[clamp(2rem,2.5vw+1rem,3rem)]">{title}</h1>
      <p className="mt-3 text-ink-2">{body}</p>
    </section>
  );
}

interface LastRun {
  planVersion: string;
  result: SolveResult;
}

function Ready({ state: server, refresh, demo }: { state: WeddingState; refresh: () => Promise<WeddingState>; demo: boolean }) {
  const w = server.weddingId;
  // The tab names the wedding that is open (DECISION #62).
  useEffect(() => {
    document.title = `${server.weddingName ?? 'Your wedding'} · Mehfil`;
  }, [server.weddingName]);
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(w));
  const [last, setLast] = useState<LastRun | null>(null);
  const [edited, setEdited] = useState<Assignment | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  // The trade-off card after Solve (DECISION #58), and whether "See details" opened the side panel's list.
  const [card, setCard] = useState(false);
  const [warmOpen, setWarmOpen] = useState(false);
  const [busy, setBusy] = useState<'solve' | 'approve' | 'add' | 'import' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // The snap-back toast (DECISION #59); `key` restarts its timer when another drag is refused.
  const [toast, setToast] = useState<{ key: number; lines: string[] } | null>(null);
  const [view, setView] = useState<View>('all');
  const [formKey, setFormKey] = useState(0);
  const [dragging, setDragging] = useState<{ householdId: string; label: string } | null>(null);
  // Before/after switch for a late-RSVP draft (DECISION #60): the draft version being shown as "before", if any.
  const [beforeFor, setBeforeFor] = useState<string | null>(null);

  // The wedding as the family sees it: a set-aside draft is hidden.
  const state: WeddingState = useMemo(() => (server.draft && dismissed.includes(draftKey(server.draft)) ? { ...server, draft: null } : server), [server, dismissed]);
  const guests = useMemo(() => mergedGuests(state), [state]);
  const plan = state.draft ?? state.approved;
  const base = plan?.assignment;
  const working = edited ?? base;
  const confirmed = guests.filter((g) => g.rsvp === 'CONFIRMED');
  const seatedCount = working ? Object.keys(working).length : 0;
  const hasPlan = Boolean(plan && seatedCount > 0);

  const request = useMemo(() => validationRequest(state), [state]);
  const validation = useMemo(() => (working ? validate(request, working) : null), [request, working]);

  const handMoved = useMemo(() => {
    const s = new Set<string>();
    if (edited && base) for (const [g, t] of Object.entries(edited)) if (base[g] !== t) s.add(g);
    return s;
  }, [edited, base]);
  const moved = useMemo(() => {
    const s = new Set(handMoved);
    if (state.draft?.source === 'RSVP_LATE') {
      for (const m of state.draft.diff ?? []) s.add(m.guestId);
      for (const g of state.draft.guestChanges?.upsert ?? []) s.add(g.guestId);
    }
    return s;
  }, [handMoved, state.draft]);

  const lastForPlan = last && plan && last.planVersion === plan.planVersion ? last.result : null;

  // A late-RSVP draft on top of a real approved plan can be compared with it, until the family moves anyone by hand.
  const lateDraft = state.draft?.source === 'RSVP_LATE' && !edited && state.approved && Object.keys(state.approved.assignment).length > 0 ? state.draft : null;
  const showingBefore = lateDraft !== null && beforeFor === lateDraft.planVersion;
  const shown = showingBefore ? state.approved!.assignment : working;

  function compareWith(before: boolean) {
    const apply = () => setBeforeFor(before && lateDraft ? lateDraft.planVersion : null);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce && typeof document.startViewTransition === 'function') document.startViewTransition(() => flushSync(apply));
    else apply();
  }
  const reasons = useMemo(() => (lastForPlan && !edited ? new Map<string, GuestRef>(lastForPlan.contention.overflow.map((g) => [g.guestId, g])) : null), [lastForPlan, edited]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor));
  const tableById = useMemo(() => new Map(state.tables.map((t) => [t.tableId, t])), [state.tables]);

  function fail(title: string, e: unknown) {
    const err = asApiError(e);
    const details = Array.isArray(err.details) ? (err.details as (Violation | InfeasibilityReason)[]).map((d) => d.message) : [];
    setNote({ tone: 'error', title, lines: [err.message, ...details] });
  }

  async function solve() {
    setBusy('solve');
    setNote(null);
    try {
      const r = await api.solve(w);
      setLast({ planVersion: r.planVersion, result: r.result });
      setEdited(null);
      await refresh();
      setWarmOpen(false);
      setCard(true);
      setNote({ tone: 'ok', title: `Draft plan ${num(r.planVersion)}: ${Object.keys(r.result.assignment ?? {}).length} guests seated, ${r.validation.hardViolations.length} rules broken.`, lines: [`Solved in ${Math.round(r.result.stats.ms)} ms. Look it over, move households if you like, then approve it.`] });
    } catch (e) {
      const err = asApiError(e);
      if (err.code === 'INFEASIBLE') setNote({ tone: 'error', title: 'These guests can’t all be seated by the rules.', lines: infeasibleLines(err.details as InfeasibilityReason[] | undefined, guests) });
      else fail('Solve didn’t work.', e);
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    if (!plan || !working) return;
    setBusy('approve');
    setNote(null);
    try {
      const r = await api.approve(w, plan.planVersion, working);
      setEdited(null);
      await refresh();
      setNote({ tone: 'ok', title: `Plan ${num(r.planVersion)} approved.`, lines: [`The server checked it again before saving: ${r.validation.hardViolations.length} rules broken.${r.guestChangesApplied ? ` ${r.guestChangesApplied} guests added to the guest list.` : ''}`] });
    } catch (e) {
      const err = asApiError(e);
      if (err.code === 'STALE_PLAN') setNote({ tone: 'error', title: 'Someone approved a newer plan first.', lines: ['This draft was made on an older plan, so it was not approved. Seat everyone again, or re-add the households.'] });
      else fail('The plan was not approved.', e);
    } finally {
      setBusy(null);
    }
  }

  function reject() {
    if (edited) {
      setEdited(null);
      setNote({ tone: 'info', title: 'Your moves were undone.' });
      return;
    }
    if (!state.draft) return;
    const next = [...dismissed, draftKey(state.draft)];
    localStorage.setItem(dismissedKey(w), JSON.stringify(next));
    setDismissed(next);
    setNote({ tone: 'info', title: `Draft ${num(state.draft.planVersion)} set aside.`, lines: [state.approved && Object.keys(state.approved.assignment).length ? `Plan ${num(state.approved.planVersion)} stands, unchanged.` : 'Nothing is seated yet.'] });
  }

  async function addHouseholds(add: Guest[]) {
    setBusy('add');
    setNote(null);
    try {
      const r = await api.rsvpLate(w, add);
      setLast({ planVersion: r.planVersion, result: r.result });
      setEdited(null);
      setFormKey((k) => k + 1);
      await refresh();
      const m = r.result.movement;
      setNote({ tone: 'ok', title: `Draft plan ${num(r.planVersion)}: ${add.length} ${add.length === 1 ? 'guest' : 'guests'} seated.`, lines: [`${m?.moved ?? 0} already-seated ${m?.moved === 1 ? 'guest moves' : 'guests move'}. Approve to add them to the guest list, or set the draft aside.`] });
    } catch (e) {
      const err = asApiError(e);
      if (err.code === 'INFEASIBLE') setNote({ tone: 'error', title: 'There’s no room for them by the rules.', lines: infeasibleLines(err.details as InfeasibilityReason[] | undefined, [...guests, ...add]) });
      else fail('The households were not added.', e);
    } finally {
      setBusy(null);
    }
  }

  /** Gap "edit" (#63): a changed or removed guest becomes a late-RSVP draft, approved like any other. */
  async function editGuest(upsert: Guest[], decline: string[], title: string) {
    setBusy('edit');
    setNote(null);
    try {
      const r = await api.rsvpLate(w, upsert, decline);
      setLast({ planVersion: r.planVersion, result: r.result });
      setEdited(null);
      setEditingId(null);
      await refresh();
      const m = r.result.movement;
      setNote({ tone: 'ok', title: `Draft plan ${num(r.planVersion)}: ${title}`, lines: [`${m?.moved ?? 0} already-seated ${m?.moved === 1 ? 'guest moves' : 'guests move'}. Approve to keep it, or set the draft aside.`] });
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } catch (e) {
      const err = asApiError(e);
      if (err.code === 'INFEASIBLE') setNote({ tone: 'error', title: 'That change can’t be seated by the rules.', lines: infeasibleLines(err.details as InfeasibilityReason[] | undefined, guests) });
      else fail('The change was not made.', e);
    } finally {
      setBusy(null);
    }
  }

  function saveEdit(before: Guest, after: Guest) {
    const what = describeEdit(before, after, (id) => tableById.get(id)?.label ?? id, (hid) => guests.filter((g) => g.householdId === hid && g.rsvp !== 'DECLINED').map((g) => g.name));
    const feudsChanged = feudsOf(guests, before.guestId).join() !== [...after.incompatibleWith].sort().join();
    if (what.length === 0 && !feudsChanged) {
      setNote({ tone: 'info', title: `Nothing changed for ${before.name}.` });
      return;
    }
    void editGuest(editChanges(guests, before, after), [], `${after.name}: ${[...what, ...(feudsChanged ? ['who they’re kept apart from'] : [])].join(', ')}.`);
  }

  function editFromPanel(guestId: string) {
    setEditingId(guestId);
    requestAnimationFrame(() => {
      const el = document.getElementById('guest-editor');
      el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      el?.focus({ preventScroll: true });
    });
  }

  /** DECISION #64: store the pasted list in one call, then seat everyone as a draft to approve. */
  async function importList(add: Guest[]) {
    setBusy('import');
    setNote(null);
    try {
      await api.importGuests(w, add);
      await refresh();
    } catch (e) {
      fail('The list was not added.', e);
      setBusy(null);
      return;
    }
    setFormKey((k) => k + 1);
    setBusy(null);
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    await solve();
  }

  function onDragStart(e: DragStartEvent) {
    const hid = e.active.data.current?.householdId as string | undefined;
    if (!hid) return;
    const members = guests.filter((g) => g.householdId === hid && working?.[g.guestId]);
    const surname = members[0]?.name.split(' ').slice(-1)[0] ?? 'Household';
    setDragging({ householdId: hid, label: `${surname} household · ${members.length}` });
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const hid = e.active.data.current?.householdId as string | undefined;
    const from = e.active.data.current?.from as string | undefined;
    const draggedGuestId = e.active.data.current?.guestId as string | undefined;
    const to = e.over?.data.current?.tableId as string | undefined;
    if (!hid || !to || !from) return;
    tryMove(hid, from, to, draggedGuestId ?? '');
  }

  /** Drag and "Move to table" (#63) go through the same check: the validator decides, a refusal snaps back. */
  function tryMove(hid: string, from: string, to: string, draggedGuestId: string) {
    if (to === from || !working || !validation) return;
    const next = moveHousehold(working, guests, hid, to);
    const check = validate(request, next);
    const label = tableById.get(to)?.label ?? to;
    const surname = guests.find((g) => g.householdId === hid)?.name.split(' ').slice(-1)[0] ?? '';
    if (check.hardViolations.length > 0) {
      // Snap back: the move is simply not applied. The table flashes red, and a toast at the bottom says why in full
      // sentences (#59), wherever the page is scrolled.
      setRefused(to);
      window.setTimeout(() => setRefused(null), 2400);
      const lines = refusalLines({ tables: state.tables, guests, before: working, violations: check.hardViolations, existing: validation.hardViolations, draggedGuestId, householdId: hid, to });
      setToast((t) => ({ key: (t?.key ?? 0) + 1, lines }));
      return;
    }
    setEdited(next);
    setSelected(to);
    const delta = check.softScore - validation.softScore;
    setNote({ tone: 'ok', title: `Moved the ${surname} household to ${label}.`, lines: [`No rule broken. Comfort score ${validation.softScore.toFixed(1)} → ${check.softScore.toFixed(1)} (${delta > 0 ? 'worse' : delta < 0 ? 'better' : 'same'}). ${demo ? 'This is the demo, so it isn’t saved.' : 'Approve to keep it.'}`] });
  }

  const count = (r: string) => guests.filter((g) => g.rsvp === r).length;
  const status = edited
    ? `Plan ${num(plan!.planVersion)} with your moves, not saved yet`
    : state.draft
      ? `Draft plan ${num(state.draft.planVersion)}, not approved yet`
      : hasPlan && state.approved
        ? `Plan ${num(state.approved.planVersion)}, approved`
        : 'No plan yet';
  const canApprove = Boolean(edited || state.draft) && hasPlan;
  const selectedTable = selected ? tableById.get(selected) : undefined;
  const seatedHere = selected && shown ? (seatsByTable(shown, showingBefore ? state.guests : guests, state.tables).get(selected) ?? []) : [];
  const show = useMemo(() => showFor(view, moved), [view, moved]);
  const seatOf = useMemo(() => new Map(Object.entries(shown ?? {})), [shown]);
  // Free seat units per table in the plan on screen, for the "Move to table" list (#63).
  const freeSeats = useMemo(() => {
    const byTable = shown ? seatsByTable(shown, showingBefore ? state.guests : guests, state.tables) : new Map<string, Guest[]>();
    return new Map(state.tables.map((t) => [t.tableId, t.seatUnits - (byTable.get(t.tableId) ?? []).reduce((n, g) => n + units(g), 0)]));
  }, [shown, showingBefore, state.guests, guests, state.tables]);

  /** On a phone the side panel sits under the hall: bring it into view, or the tap seems to do nothing (#63). */
  function selectTable(id: string) {
    setSelected(id);
    if (window.matchMedia('(max-width: 1023px)').matches) {
      requestAnimationFrame(() => document.getElementById('table-head')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
    }
  }
  const blocked = state.approved ? null : 'Approve a seating plan first: new households are seated around the approved plan.';

  const traded = hasPlan && working ? tradeoffs(state.tables, guests, working) : null;
  // Shown only for the plan the last Solve produced, until the family moves anyone.
  const showCard = card && traded !== null && lastForPlan !== null && !edited;

  /** Close the card; with View Transitions (and no reduced-motion request) it morphs into the side panel (#58 4A). */
  function closeCard(animate = true) {
    const close = () => flushSync(() => setCard(false));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animate && !reduce && typeof document.startViewTransition === 'function') {
      document.startViewTransition(close);
      // A transition waits for a rendered frame; a background tab renders none. Never leave the card stuck open.
      window.setTimeout(() => setCard(false), 1000);
    } else close();
  }

  function showDetails() {
    closeCard(false);
    setWarmOpen(true);
    const target = document.getElementById('tradeoffs');
    target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  }

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      {demo && (
        <p role="note" className="mt-2 rounded-xl bg-paper-2 px-5 py-3 text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-gold-line)]">
          <strong className="font-semibold text-ink">This is the demo wedding.</strong> 400 made-up guests with real family rules. Open a table, filter the hall, try moving a household: nothing you do here is saved.
        </p>
      )}
      <section className="pt-4 pb-8">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)] text-ink">{state.weddingName ?? 'Your wedding'}</h1>
        {DEMO_DETAILS[w] && (
          <p className="mt-2 font-display text-[clamp(1.25rem,0.6vw+1.05rem,1.6rem)] text-gold-text">
            {[DEMO_DETAILS[w].couple, DEMO_DETAILS[w].event, `${count('CONFIRMED')} guests`, DEMO_DETAILS[w].date].join(' · ')}
          </p>
        )}
        <p className="mt-4 max-w-[60ch] text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">
          {guests.length === 0
            ? 'No guests yet. Add your first households below, then approve their seats.'
            : `${count('CONFIRMED')} coming, ${count('PENDING')} not sure yet, ${count('DECLINED')} declined. ${state.tables.length} tables, ${state.tables.filter((t) => t.zone === 'WARM').length} by the heaters.`}
        </p>
      </section>

      <section className="mb-6 rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h2 className="text-[clamp(1.4rem,0.75vw+1rem,1.9rem)]">{status}</h2>
            {hasPlan && validation && (
              <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
                <Stat label="Seated" value={`${seatedCount} of ${confirmed.length}`} />
                <Stat label="Rules broken" value={`${validation.hardViolations.length} of 7`} />
                <Stat label="Comfort score" value={validation.softScore.toFixed(1)} />
                {lastForPlan && !edited && <Stat label="Solved in" value={`${Math.round(lastForPlan.stats.ms)} ms`} />}
              </dl>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {demo && (
              // #65 G1: the demo saves nothing; moves stay in this browser until undone.
              <>
                {edited && (
                  <Button variant="line" onClick={reject}>
                    Undo my moves
                  </Button>
                )}
                <Link to={OWN_WEDDING_PATH} className="inline-flex h-12 items-center rounded-full bg-accent px-6 text-[0.95rem] font-semibold text-accent-ink no-underline hover:bg-accent-2 focus-visible:outline-2 focus-visible:outline-focus">
                  Plan your own wedding
                </Link>
              </>
            )}
            {!demo && canApprove && (
              <>
                <Button onClick={approve} disabled={busy !== null || (validation?.hardViolations.length ?? 0) > 0}>
                  {busy === 'approve' ? 'Approving…' : edited ? 'Approve my changes' : 'Approve'}
                </Button>
                <Button variant="line" onClick={reject} disabled={busy !== null}>
                  {edited ? 'Undo my moves' : 'Set draft aside'}
                </Button>
              </>
            )}
            {!demo && confirmed.length > 0 && (
              <Button variant={canApprove ? 'line' : 'fill'} onClick={solve} disabled={busy !== null}>
                {busy === 'solve' ? 'Seating…' : hasPlan ? 'Seat everyone from scratch' : `Seat ${confirmed.length} guests`}
              </Button>
            )}
            {!demo && state.approved && Object.keys(state.approved.assignment).length > 0 && (
              // The approved plan for the venue (#63): print / PDF / CSV.
              <Link to={`/w/${w}/print`} className="inline-flex h-12 items-center rounded-full px-6 text-[0.95rem] font-semibold text-ink no-underline shadow-[inset_0_0_0_1.5px_var(--color-ink-2)] hover:shadow-[inset_0_0_0_1.5px_var(--color-gold-line)] focus-visible:outline-2 focus-visible:outline-focus">
                Print the approved plan
              </Link>
            )}
          </div>
        </div>
        <div className="mt-5 empty:hidden" aria-live="polite">
          {note && <Notice {...note} />}
        </div>
      </section>

      {showCard && <TradeoffCard tradeoffs={traded} onClose={() => closeCard()} onDetails={showDetails} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="hall-head" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <h2 id="hall-head" className="text-[clamp(2rem,2.5vw+1rem,3.5rem)]">
              The hall
            </h2>
            <ViewSwitch view={view} onChange={setView} showMoved={moved.size > 0} />
          </div>
          {lateDraft && (
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <CompareSwitch before={showingBefore} onChange={compareWith} />
              <p className="m-0 text-sm text-ink-2" aria-live="polite">
                {showingBefore ? `Plan ${num(state.approved!.planVersion)}, as approved. The late households aren’t seated in it.` : `Draft ${num(lateDraft.planVersion)}: the late households seated, ${lateDraft.diff?.length ?? 0} already-seated ${(lateDraft.diff?.length ?? 0) === 1 ? 'guest' : 'guests'} moved.`}
              </p>
            </div>
          )}
          <Hall tables={state.tables} guests={showingBefore ? state.guests : guests} assignment={hasPlan ? shown : undefined} selectedTable={selected} onSelectTable={selectTable} moved={moved} refused={refused} show={show} draggable={hasPlan && busy === null && !showingBefore} glide={lateDraft !== null} />
          <div className="mt-4">
            <HallLegend />
          </div>
        </section>

        <aside className="grid min-w-0 content-start gap-6">
          {selectedTable ? (
            <DetailPanel table={selectedTable} people={seatedHere} explanations={lastForPlan?.explanations ?? null} handMoved={handMoved} draggable={hasPlan && busy === null && !showingBefore} tables={state.tables} free={freeSeats} onMove={tryMove} onEdit={demo ? undefined : editFromPanel} />
          ) : (
            <p className="rounded-[var(--radius-card)] bg-paper-2 p-6 text-ink-2 shadow-[var(--shadow-card)]">{hasPlan ? 'Pick a table to see who sits there and why. Drag a chair to move that household.' : 'Seat the guests, then pick a table to see who sits there and why.'}</p>
          )}
          {lateDraft && <DiffPanel draft={lateDraft} approved={state.approved!} guests={guests} tables={state.tables} ms={lastForPlan ? lastForPlan.stats.ms : null} />}
          {hasPlan && working && validation && <RulePanel rules={checklist(state.tables, guests, working, validation.hardViolations)} validation={validation} warm={warmFacts(state.tables, guests, working)} reasons={reasons} summary={lastForPlan && !edited ? (lastForPlan.contention.summary ?? null) : null} tradeoffs={traded ?? { warm: null, split: null }} morphTarget={!showCard} warmOpen={warmOpen} />}
        </aside>
      </div>

      {demo ? (
        <section className="mt-10 rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] sm:p-8">
          <h2 className="text-[clamp(1.6rem,1vw+1.2rem,2.2rem)]">Seat your own wedding</h2>
          <p className="mt-2 max-w-[62ch] text-ink-2">Make an account, name your wedding, pick the size of your hall and paste your guest list from a spreadsheet. Mehfil seats everyone by your family’s rules, and every plan you approve is saved.</p>
          <Link to={OWN_WEDDING_PATH} className="mt-5 inline-flex h-12 items-center rounded-full bg-accent px-6 text-[0.95rem] font-semibold text-accent-ink no-underline hover:bg-accent-2 focus-visible:outline-2 focus-visible:outline-focus">
            Plan your own wedding
          </Link>
        </section>
      ) : (
      <>
      <div className="mt-10">
        {/* #65 G3: open by itself on an empty wedding, folded away once there are guests. */}
        <AddGuide open={guests.length === 0} />
      </div>

      <div className="mt-6">
        <GuestEditor
          guests={guests}
          tables={state.tables}
          seatOf={seatOf}
          blocked={!state.approved ? 'Approve a seating plan first: changes are seated around the approved plan.' : state.draft || edited ? 'Approve or set aside the plan waiting above first, so its changes aren’t lost.' : null}
          busy={busy === 'edit'}
          selectedId={editingId}
          onSelect={setEditingId}
          onSave={saveEdit}
          onRemove={(g) => void editGuest([], [g.guestId], `${g.name} taken off the guest list.`)}
        />
      </div>

      <div className="mt-6">
        <ImportPanel key={`import-${formKey}`} existing={guests} busy={busy === 'import' || busy === 'solve'} onImport={importList} />
      </div>

      <div className="mt-6">
        <HouseholdForm key={formKey} existing={guests} blocked={blocked} busy={busy === 'add'} onSubmit={addHouseholds} />
      </div>
      </>
      )}

      {toast && <Toast key={toast.key} lines={toast.lines} onClose={() => setToast(null)} />}

      <DragOverlay dropAnimation={{ duration: 220 }}>{dragging ? <div className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink shadow-[var(--shadow-card)]">{dragging.label}</div> : null}</DragOverlay>
    </DndContext>
  );
}

function showFor(view: View, moved: ReadonlySet<string>) {
  if (view === 'all') return undefined;
  return (t: VenueTable, people: Guest[]) => {
    if (view === 'warm') return t.zone === 'WARM';
    if (view === 'step-free') return t.accessible;
    if (view === 'apart') return people.some((g) => g.incompatibleWith.length > 0);
    return people.some((g) => moved.has(g.guestId));
  };
}

function ViewSwitch({ view, onChange, showMoved }: { view: View; onChange: (v: View) => void; showMoved: boolean }) {
  const opts: [View, string][] = [
    ['all', 'Everyone'],
    ['warm', 'Warm'],
    ['step-free', 'Step-free'],
    ['apart', 'Feuds'],
    ...(showMoved ? ([['moved', 'Moved']] as [View, string][]) : []),
  ];
  return (
    <fieldset className="m-0 flex max-w-full min-w-0 overflow-x-auto rounded-full border-0 bg-paper-2 p-1 shadow-[inset_0_0_0_1px_var(--color-rule)]">
      <legend className="sr-only">Show</legend>
      {opts.map(([v, label]) => (
        <label key={v} className={cn('shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 py-2 text-sm sm:px-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus', view === v ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink')}>
          <input type="radio" name="view" value={v} checked={view === v} onChange={() => onChange(v)} className="sr-only" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function CompareSwitch({ before, onChange }: { before: boolean; onChange: (before: boolean) => void }) {
  const opts: [boolean, string][] = [
    [true, 'Approved plan'],
    [false, 'With the late RSVP'],
  ];
  return (
    <fieldset className="m-0 flex rounded-full border-0 bg-paper-2 p-1 shadow-[inset_0_0_0_1px_var(--color-gold-deep)]">
      <legend className="sr-only">Compare</legend>
      {opts.map(([b, label]) => (
        <label key={label} className={cn('cursor-pointer rounded-full px-4 py-2 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus', before === b ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink')}>
          <input type="radio" name="compare" checked={before === b} onChange={() => onChange(b)} className="sr-only" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 font-display text-[1.95rem] leading-tight text-ink">{value}</dd>
    </div>
  );
}
