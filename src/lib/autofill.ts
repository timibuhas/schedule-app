import type { Position } from "@prisma/client";
import { addToCount, cameraMaxFor, emptyCount, isCameraInRotation, type MemberCount, type MonthQuota } from "./quota";

export interface OpenSlot {
  serviceId: string;
  date: string;
  time: string;
  position: Position;
}

export interface AutofillInput {
  slots: OpenSlot[];
  memberIds: string[];
  /** Members allowed on the Live position */
  directorIds: string[];
  /** Current counts this month, per member */
  counts: Record<string, MemberCount>;
  /** Members already in each service */
  serviceMembers: Record<string, string[]>;
  /** Number of programmes each member already does on each date: `${date}|${userId}` */
  dayLoad: Record<string, number>;
  /** Historical (e.g. last 6 months) counts per role, for long-term balance */
  history: Record<string, MemberCount>;
  quota: MonthQuota;
}

export interface AutofillResult {
  serviceId: string;
  position: Position;
  userId: string;
}

/** Candidates tried per programme for the cameras (arrangements grow as n·(n-1)·(n-2)). */
const CAMERA_POOL = 9;

/**
 * Balanced fill, programme by programme in date order. Live first (only Live-capable members),
 * then the programme's open cameras together: the best candidates are tried in every camera
 * arrangement, so the camera rotation holds wherever possible. Monthly caps and rotation are
 * relaxed (never the Live restriction) only when nobody else is available.
 */
export function autofill(input: AutofillInput): AutofillResult[] {
  const directors = new Set(input.directorIds);
  const { quota } = input;
  const counts: Record<string, MemberCount> = {};
  for (const id of input.memberIds) counts[id] = cloneCount(input.counts[id] ?? emptyCount());
  const serviceMembers: Record<string, Set<string>> = {};
  for (const [sid, ids] of Object.entries(input.serviceMembers)) serviceMembers[sid] = new Set(ids);
  const dayLoad = { ...input.dayLoad };
  const results: AutofillResult[] = [];
  // Live slots still to be filled in this run: Live-capable members must keep room for them.
  let liveLeft = input.slots.filter((s) => s.position === "DIRECTOR").length;

  const assign = (slot: OpenSlot, id: string) => {
    results.push({ serviceId: slot.serviceId, position: slot.position, userId: id });
    serviceMembers[slot.serviceId].add(id);
    addToCount(counts[id], slot.position);
    const k = `${slot.date}|${id}`;
    dayLoad[k] = (dayLoad[k] ?? 0) + 1;
  };

  /** Lower is better: least loaded first, then long-term balance. */
  const baseScore = (id: string, date: string, isDir: boolean) => {
    const c = counts[id];
    const h = input.history[id] ?? emptyCount();
    // For camera slots, keep Live-capable members who still owe Live shifts for the Live slots.
    const owesLive = !isDir && directors.has(id) && c.director < quota.directorMin ? 1 : 0;
    return [c.total, owesLive, isDir ? c.director : c.camera, dayLoad[`${date}|${id}`] ?? 0, isDir ? h.director : h.camera, h.total];
  };
  const compare = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };

  for (const group of groupByService(input.slots)) {
    const { serviceId, date } = group[0];
    const taken = (serviceMembers[serviceId] ??= new Set());

    // 1. Live
    for (const slot of group.filter((s) => s.position === "DIRECTOR")) {
      const candidates = input.memberIds.filter((id) => !taken.has(id) && directors.has(id));
      const within = candidates.filter((id) => counts[id].total < quota.max && counts[id].director < quota.directorMax);
      const pool = (within.length ? within : candidates).sort(
        (a, b) => compare(baseScore(a, date, true), baseScore(b, date, true)) || a.localeCompare(b),
      );
      if (pool.length) assign(slot, pool[0]);
      liveLeft--;
    }

    // 2. Cameras, chosen together (Live slots of later programmes are still ahead)
    const cams = group.filter((s) => s.position !== "DIRECTOR");
    if (!cams.length) continue;
    const candidates = input.memberIds.filter((id) => !taken.has(id));
    const within = candidates.filter((id) => counts[id].total < quota.max && counts[id].camera < cameraMaxFor(quota, directors.has(id)));
    const ranked = (ids: string[]) =>
      [...ids].sort((a, b) => compare(baseScore(a, date, false), baseScore(b, date, false)) || a.localeCompare(b));
    // Prefer members within their caps; top up with the rest only if needed.
    const pool = [...ranked(within), ...ranked(candidates.filter((id) => !within.includes(id)))].slice(0, Math.max(CAMERA_POOL, cams.length));
    const liveSpare = [...directors].reduce((n, id) => n + Math.max(0, quota.max - (counts[id]?.total ?? quota.max)), 0);

    let best: { ids: (string | null)[]; cost: number[] } | null = null;
    for (const ids of arrangements(pool, cams.length)) {
      // Cost: members outside caps, Live shortfall, rotation breaks, then load, then how often each did that camera.
      let outside = 0;
      let breaks = 0;
      let load = 0;
      let rank = 0;
      let samePosition = 0;
      let directorsUsed = 0;
      ids.forEach((id, i) => {
        if (!id) return;
        if (!within.includes(id)) outside++;
        if (directors.has(id) && counts[id].total < quota.max) directorsUsed++;
        if (!isCameraInRotation(counts[id], cams[i].position)) breaks++;
        load += counts[id].total;
        rank += pool.indexOf(id);
        samePosition += counts[id].byPosition[cams[i].position];
      });
      const filled = ids.filter(Boolean).length;
      // Would this leave too little Live-capable room for the Live slots still ahead?
      const liveShort = Math.max(0, liveLeft - (liveSpare - directorsUsed));
      const cost = [-filled, outside, liveShort, breaks, load, samePosition, rank];
      if (!best || compare(cost, best.cost) < 0) best = { ids, cost };
    }
    best?.ids.forEach((id, i) => id && assign(cams[i], id));
  }
  return results;
}

/** Slots grouped per service, in date/time order; Live first inside each group. */
function groupByService(slots: OpenSlot[]): OpenSlot[][] {
  const sorted = [...slots].sort((a, b) => {
    const dir = Number(b.position === "DIRECTOR") - Number(a.position === "DIRECTOR");
    return a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.serviceId.localeCompare(b.serviceId) || dir || a.position.localeCompare(b.position);
  });
  const groups: OpenSlot[][] = [];
  for (const s of sorted) {
    const last = groups[groups.length - 1];
    if (last && last[0].serviceId === s.serviceId) last.push(s);
    else groups.push([s]);
  }
  return groups;
}

/** Every ordered choice of `k` distinct members (null = leave empty when too few). */
function* arrangements(pool: string[], k: number, used: Set<string> = new Set()): Generator<(string | null)[]> {
  if (k === 0) {
    yield [];
    return;
  }
  let any = false;
  for (const id of pool) {
    if (used.has(id)) continue;
    any = true;
    used.add(id);
    for (const rest of arrangements(pool, k - 1, used)) yield [id, ...rest];
    used.delete(id);
  }
  if (!any) for (const rest of arrangements(pool, k - 1, used)) yield [null, ...rest];
}

function cloneCount(c: MemberCount): MemberCount {
  return { ...c, byPosition: { ...c.byPosition } };
}
