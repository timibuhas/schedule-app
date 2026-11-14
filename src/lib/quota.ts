import type { Position } from "@prisma/client";
import { POSITION_LABELS } from "./positions";

export const CAMERA_POSITIONS: Position[] = ["CAMERA_1", "CAMERA_2", "CAMERA_3"];

/** How many slots each active member should cover in a month. */
export interface MonthQuota {
  totalSlots: number;
  directorSlots: number;
  cameraSlots: number;
  members: number;
  /** Members allowed on the Live position */
  directors: number;
  /** Everyone must take at least this many slots */
  min: number;
  /** Nobody may self-sign-up for more than this */
  max: number;
  /** Most Live shifts a Live-capable member may take (always leaves room for a camera shift) */
  directorMax: number;
  /** Live shifts reserved for each Live-capable member (their fair share) */
  directorMin: number;
}

export function computeQuota(activeServices: number, activeMembers: number, directors: number): MonthQuota {
  const totalSlots = activeServices * 4;
  const directorSlots = activeServices;
  const n = Math.max(activeMembers, 1);
  const max = Math.ceil(totalSlots / n);
  // Fair share of Live among Live-capable members, but never "only Live": keep at least one camera shift.
  const directorMax = directors ? Math.min(Math.ceil(directorSlots / directors), Math.max(1, max - 1)) : 0;
  const directorMin = directors ? Math.min(Math.floor(directorSlots / directors), directorMax) : 0;
  return {
    totalSlots,
    directorSlots,
    cameraSlots: activeServices * 3,
    members: activeMembers,
    directors,
    min: activeMembers ? Math.floor(totalSlots / n) : 0,
    max,
    directorMax,
    directorMin,
  };
}

/**
 * Camera shifts a member may take: Live-capable members keep room for their Live share,
 * but only as much of it as they can still get (`director` taken + `freeLive` still open).
 */
export function cameraMaxFor(quota: MonthQuota, canDirect: boolean, director = 0, freeLive = Infinity): number {
  return canDirect ? quota.max - Math.min(quota.directorMin, director + freeLive) : quota.max;
}

export interface MemberCount {
  total: number;
  director: number;
  camera: number;
  byPosition: Record<Position, number>;
}

export function emptyCount(): MemberCount {
  return { total: 0, director: 0, camera: 0, byPosition: { DIRECTOR: 0, CAMERA_1: 0, CAMERA_2: 0, CAMERA_3: 0 } };
}

export function addToCount(count: MemberCount, position: Position): void {
  count.total++;
  count.byPosition[position]++;
  if (position === "DIRECTOR") count.director++;
  else count.camera++;
}

/** Camera rotation: a member may only take the camera(s) they have done least this month. */
export function isCameraInRotation(count: MemberCount, position: Position): boolean {
  const least = Math.min(...CAMERA_POSITIONS.map((p) => count.byPosition[p]));
  return count.byPosition[position] <= least;
}

/**
 * Returns an error message (Romanian) when the member may not take this position, otherwise null.
 * `freeLive`: Live positions the member can still take. `rotation` off drops the camera rotation
 * and the Live/camera split; `monthLimit` off drops the monthly maximum. The Live permission always applies.
 */
export function signUpBlockReason(
  count: MemberCount,
  position: Position,
  quota: MonthQuota,
  canDirect: boolean,
  { freeLive = Infinity, rotation = true, monthLimit = true }: { freeLive?: number; rotation?: boolean; monthLimit?: boolean } = {},
): string | null {
  if (position === "DIRECTOR" && !canDirect) {
    return "Poziția Live este doar pentru membrii desemnați de administrator.";
  }
  if (monthLimit && count.total >= quota.max) {
    return `Ai atins numărul maxim de ture pe lună (${quota.max}). Lasă loc și celorlalți colegi.`;
  }
  if (!rotation) return null;
  if (position === "DIRECTOR") {
    if (count.director >= quota.directorMax) {
      return `Ai atins numărul maxim de ture pe poziția Live luna aceasta (${quota.directorMax}). Alege o cameră.`;
    }
    return null;
  }
  const cameraMax = cameraMaxFor(quota, canDirect, count.director, freeLive);
  // The camera cap is the monthly maximum minus the Live share, so it goes with the monthly limit.
  if (monthLimit && count.camera >= cameraMax) {
    return `Ai atins numărul maxim de ture la camere luna aceasta (${cameraMax}). Alege poziția Live.`;
  }
  if (!isCameraInRotation(count, position)) {
    const options = CAMERA_POSITIONS.filter((p) => isCameraInRotation(count, p)).map((p) => POSITION_LABELS[p]);
    const times = count.byPosition[position] === 1 ? "o dată" : `de ${count.byPosition[position]} ori`;
    return `Pentru rotație egală, alege ${options.join(" sau ")}: ai fost deja la ${POSITION_LABELS[position]} ${times} luna aceasta.`;
  }
  return null;
}
