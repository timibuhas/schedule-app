import type { Position } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { autofill, type OpenSlot } from "./autofill";
import { bucharestToUtc, buildCalendar, escapeText, EVENT_DURATION_MINUTES, foldLine } from "./calendar";
import { addMonths, todayKey } from "./dates";
import { adminAlertDate, adminAlertMessage, reminderDates, reminderMessage, warningMessage, warningMonths } from "./notify-rules";
import { localPhone, normalizePhone } from "./phone";
import { POSITIONS } from "./positions";
import { addToCount, cameraMaxFor, computeQuota, emptyCount, isCameraInRotation, signUpBlockReason, type MemberCount } from "./quota";
import { memberMonths } from "./schedule";
import { toGsm } from "./sms";
import { normalizeUsername } from "./username";
import { DEFAULT_TEMPLATE, normalizeTime, parseTemplate, parseTimes, templateServices } from "./template";


describe("phone", () => {
  it("normalizes Romanian mobile formats", () => {
    expect(normalizePhone("0722 123 456")).toBe("+40722123456");
    expect(normalizePhone("+40-722-123-456")).toBe("+40722123456");
    expect(normalizePhone("0040722123456")).toBe("+40722123456");
    expect(normalizePhone("40722123456")).toBe("+40722123456");
  });
  it("rejects invalid numbers", () => {
    expect(normalizePhone("0212345678")).toBeNull(); // landline
    expect(normalizePhone("07221234")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
  });
  it("formats back to local", () => {
    expect(localPhone("+40722123456")).toBe("0722123456");
  });
});

describe("dates", () => {
  it("adds months across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("uses the Bucharest calendar day", () => {
    // 22:30 UTC on Oct 24 is already Oct 25 in Bucharest (UTC+3 in summer time)
    expect(todayKey(new Date("2026-10-24T22:30:00Z"))).toBe("2026-10-25");
  });
});

/** Build a MemberCount from per-position counts: [Live, față, mijloc, spate]. */
function cnt(live: number, c1: number, c2: number, c3: number): MemberCount {
  const c = emptyCount();
  const add = (p: Position, n: number) => { for (let i = 0; i < n; i++) addToCount(c, p); };
  add("DIRECTOR", live); add("CAMERA_1", c1); add("CAMERA_2", c2); add("CAMERA_3", c3);
  return c;
}

/** Runs autofill on a full month and returns per-member counts. */
function fillMonth(month: string, n: number, d: number) {
  const ids = Array.from({ length: n }, (_, i) => `m${i}`);
  const directorIds = ids.slice(0, d);
  const services = templateServices(month, DEFAULT_TEMPLATE);
  const slots: OpenSlot[] = services.flatMap((s) => POSITIONS.map((position) => ({ serviceId: `${s.date}-${s.time}`, ...s, position })));
  const quota = computeQuota(services.length, n, d);
  const res = autofill({ slots, memberIds: ids, directorIds, counts: {}, serviceMembers: {}, dayLoad: {}, history: {}, quota });
  const per: Record<string, MemberCount> = Object.fromEntries(ids.map((id) => [id, emptyCount()]));
  for (const r of res) addToCount(per[r.userId], r.position);
  return { ids, directorIds, quota, res, per, slots };
}

describe("quota", () => {
  it("8 programmes, 8 members, 4 of them on Live: 4 shifts each, Live split 2 each", () => {
    const q = computeQuota(8, 8, 4);
    expect(q).toMatchObject({ totalSlots: 32, min: 4, max: 4, directorMax: 2, directorMin: 2 });
    expect(cameraMaxFor(q, true)).toBe(2); // Live members: 2 Live + 2 camera
    expect(cameraMaxFor(q, false)).toBe(4); // camera-only members
  });
  it("never 'only Live', even with few Live members", () => {
    const q = computeQuota(8, 8, 1);
    expect(q.directorMax).toBe(3); // at least 1 camera shift out of 4
  });
  it("handles uneven splits (5 Sundays, 7 members, 3 on Live)", () => {
    const q = computeQuota(10, 7, 3);
    expect(q.min).toBe(5);
    expect(q.max).toBe(6);
    expect(q.directorMax).toBe(4);
    expect(q.directorMin).toBe(3);
  });
  it("blocks Live for members who are cameras-only", () => {
    const q = computeQuota(8, 8, 4);
    expect(signUpBlockReason(cnt(0, 0, 0, 0), "DIRECTOR", q, false)).toMatch(/desemnați/);
    expect(signUpBlockReason(cnt(0, 0, 0, 0), "DIRECTOR", q, true)).toBeNull();
  });
  it("keeps Live members balanced between Live and cameras", () => {
    const q = computeQuota(8, 8, 4);
    expect(signUpBlockReason(cnt(2, 0, 0, 0), "DIRECTOR", q, true)).toMatch(/Live/); // already 2 Live
    expect(signUpBlockReason(cnt(0, 1, 1, 0), "CAMERA_3", q, true)).toMatch(/Alege poziția Live/); // owes Live
    expect(signUpBlockReason(cnt(1, 1, 0, 0), "CAMERA_2", q, true)).toBeNull();
  });
  it("rotates cameras: only the least-used camera(s)", () => {
    const q = computeQuota(8, 8, 4);
    expect(signUpBlockReason(cnt(0, 1, 0, 0), "CAMERA_1", q, false)).toMatch(/Camera mijloc sau Camera spate/);
    expect(signUpBlockReason(cnt(0, 1, 0, 0), "CAMERA_2", q, false)).toBeNull();
    expect(signUpBlockReason(cnt(0, 1, 1, 1), "CAMERA_1", q, false)).toBeNull(); // all equal again
    expect(isCameraInRotation(cnt(0, 2, 1, 1), "CAMERA_1")).toBe(false);
  });
  it("blocks above the monthly maximum", () => {
    const q = computeQuota(8, 8, 4);
    expect(signUpBlockReason(cnt(0, 2, 1, 1), "CAMERA_2", q, false)).toMatch(/maxim de ture pe lună/);
  });
});

describe("autofill", () => {
  it.each([
    [8, 4], [8, 3], [8, 8], [6, 2], [9, 4], [10, 5], [12, 6],
  ])("fills a 5-Sunday month with %i members (%i on Live) fairly", (n, d) => {
    const { ids, directorIds, quota, res, per } = fillMonth("2026-11", n, d);
    expect(res).toHaveLength(40);
    const totals = ids.map((id) => per[id].total);
    expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(1);
    for (const id of ids) {
      const c = per[id];
      // Live only for Live-capable members, never more than their cap, never "only Live"
      if (!directorIds.includes(id)) expect(c.director).toBe(0);
      else {
        expect(c.director).toBeLessThanOrEqual(quota.directorMax);
        expect(c.camera).toBeGreaterThan(0);
      }
      // Camera rotation: counts per camera differ by at most 1
      const cams = [c.byPosition.CAMERA_1, c.byPosition.CAMERA_2, c.byPosition.CAMERA_3];
      expect(Math.max(...cams) - Math.min(...cams)).toBeLessThanOrEqual(1);
    }
    // Live shared evenly among Live members
    const lives = directorIds.map((id) => per[id].director);
    expect(Math.max(...lives) - Math.min(...lives)).toBeLessThanOrEqual(1);
  });

  it("4-Sunday month, 8 members, 4 on Live: Live members do 2 Live + 2 camera, others 4 cameras rotated", () => {
    const { ids, directorIds, res, per } = fillMonth("2026-12", 8, 4);
    expect(res).toHaveLength(32);
    for (const id of ids) {
      const c = per[id];
      expect(c.total).toBe(4);
      expect(c.director).toBe(directorIds.includes(id) ? 2 : 0);
      expect(Math.max(c.byPosition.CAMERA_1, c.byPosition.CAMERA_2, c.byPosition.CAMERA_3)).toBeLessThanOrEqual(2);
    }
  });

  it("never puts the same person twice in one programme", () => {
    const { res } = fillMonth("2026-11", 8, 4);
    const keys = res.map((r) => `${r.serviceId}|${r.userId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("leaves Live empty when nobody may do Live", () => {
    const { res } = fillMonth("2026-11", 8, 0);
    expect(res.some((r) => r.position === "DIRECTOR")).toBe(false);
    expect(res).toHaveLength(30);
  });

  it("tops up members who already signed up", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const services = templateServices("2026-11", DEFAULT_TEMPLATE).slice(0, 8);
    const slots: OpenSlot[] = services.slice(1).flatMap((s) => POSITIONS.map((position) => ({ serviceId: `${s.date}-${s.time}`, ...s, position })));
    const quota = computeQuota(8, 8, 4);
    const res = autofill({ slots, memberIds: ids, directorIds: ids.slice(0, 4), counts: { a: cnt(2, 1, 1, 0) }, serviceMembers: {}, dayLoad: {}, history: {}, quota });
    expect(res.some((r) => r.userId === "a")).toBe(false);
  });

  it("leaves slots empty when there are too few members", () => {
    const res = autofill({
      slots: POSITIONS.map((position) => ({ serviceId: "s", date: "2026-11-01", time: "10:00", position })),
      memberIds: ["a", "b"],
      directorIds: ["a"],
      counts: {},
      serviceMembers: {},
      dayLoad: {},
      history: {},
      quota: computeQuota(1, 2, 1),
    });
    expect(res).toHaveLength(2);
  });

  it("prefers Live members with fewer historical Live turns", () => {
    const res = autofill({
      slots: [{ serviceId: "s", date: "2026-11-01", time: "10:00", position: "DIRECTOR" }],
      memberIds: ["a", "b"],
      directorIds: ["a", "b"],
      counts: {},
      serviceMembers: {},
      dayLoad: {},
      history: { a: cnt(4, 1, 1, 0), b: cnt(0, 2, 2, 2) },
      quota: computeQuota(1, 2, 2),
    });
    expect(res[0].userId).toBe("b");
  });
});

describe("notification rules", () => {
  it("reminds 2 days before (optionally also 1 day before)", () => {
    expect(reminderDates("2026-10-30", false)).toEqual(["2026-11-01"]); // Friday -> Sunday
    expect(reminderDates("2026-10-30", true)).toEqual(["2026-10-31", "2026-11-01"]);
    expect(adminAlertDate("2026-10-29")).toBe("2026-11-01"); // Thursday -> Sunday
    expect(adminAlertDate("2026-12-02")).toBe("2026-12-05"); // works for a Saturday programme too
  });
  it("warns about the current month, and the next only when it is open", () => {
    expect(warningMonths("2026-11-03", null)).toEqual(["2026-11"]);
    expect(warningMonths("2026-11-17", null)).toEqual(["2026-11"]);
    expect(warningMonths("2026-11-20", null)).toEqual([]);
    expect(warningMonths("2026-11-27", "2026-12")).toEqual(["2026-12"]);
    expect(warningMonths("2026-12-20", "2027-01")).toEqual(["2027-01"]);
    expect(warningMonths("2026-11-06", "2026-12")).toEqual([]);
  });
  it("builds short GSM-safe messages", () => {
    const msg = reminderMessage("Ion Popescu", "2026-11-01", [
      { time: "17:00", position: "DIRECTOR" },
      { time: "10:00", position: "CAMERA_2" },
    ]);
    expect(toGsm(msg)).toBe("Salut Ion! Esti programat duminica 1.11: 10:00 Camera mijloc, 17:00 Live. Multumim!");
    expect(toGsm(reminderMessage("Ana", "2026-12-05", [{ time: "10:00", position: "CAMERA_1" }]))).toContain("sambata 5.12: 10:00 Camera fata");
    expect(adminAlertMessage("2026-11-01", 3, "x")).toMatch(/^Geneza Live: duminică 1.11 mai sunt 3/);
    const warn = warningMessage("Ana", 1, 4, "2026-11", "https://exemplu.ro/app?luna=2026-11");
    expect(warn.length).toBeLessThanOrEqual(160);
    expect(toGsm("Ștefan și Țuțu, ăâî")).toBe("Stefan si Tutu, aai");
  });
});

describe("open months", () => {
  it("shows October and November now, then only the current month", () => {
    expect(memberMonths("2026-10-24", "2026-11")).toEqual(["2026-10", "2026-11"]);
    expect(memberMonths("2026-11-24", "2026-11")).toEqual(["2026-11"]);
    expect(memberMonths("2026-12-01", "2026-11")).toEqual(["2026-12"]);
    expect(memberMonths("2026-12-25", "2027-01")).toEqual(["2026-12", "2027-01"]); // admin opened January early
  });
});

describe("template", () => {
  it("parses and normalizes times", () => {
    expect(normalizeTime("9:30")).toBe("09:30");
    expect(normalizeTime("17.00")).toBe("17:00");
    expect(normalizeTime("25:00")).toBeNull();
    expect(parseTimes("17:00, 10:00 10:00")).toEqual(["10:00", "17:00"]);
    expect(parseTimes("")).toEqual([]);
    expect(parseTimes("10:00, abc")).toBeNull();
  });
  it("generates a Saturday-only month", () => {
    const res = templateServices("2026-12", [{ weekday: 6, time: "10:00" }]);
    expect(res.map((r) => r.date)).toEqual(["2026-12-05", "2026-12-12", "2026-12-19", "2026-12-26"]);
  });
  it("falls back to Sunday 10:00 + 17:00", () => {
    expect(parseTemplate(undefined)).toEqual(DEFAULT_TEMPLATE);
    expect(templateServices("2026-11", parseTemplate("not json"))).toHaveLength(10);
  });
});

describe("emptyCount", () => {
  it("returns a fresh object", () => {
    const a = emptyCount();
    a.total++;
    expect(emptyCount().total).toBe(0);
  });
});

describe("calendar feed", () => {
  it("converts Bucharest time to UTC in winter and summer time", () => {
    expect(bucharestToUtc("2026-11-01", "10:00").toISOString()).toBe("2026-11-01T08:00:00.000Z"); // UTC+2
    expect(bucharestToUtc("2026-06-07", "10:00").toISOString()).toBe("2026-06-07T07:00:00.000Z"); // UTC+3
    expect(bucharestToUtc("2026-10-25", "17:00").toISOString()).toBe("2026-10-25T15:00:00.000Z"); // day DST ends
  });
  it("escapes and folds text per RFC 5545", () => {
    expect(escapeText("Notă; a, b\nc")).toBe(String.raw`Notă\; a\, b\nc`);
    const folded = foldLine(`DESCRIPTION:${"ă".repeat(60)}`);
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").slice(1).every((l) => l.startsWith(" "))).toBe(true);
  });
  it("builds a valid feed with events and reminders", () => {
    const ics = buildCalendar(
      "Geneza Live – Turele mele",
      [{ uid: "a1@geneza-live", date: "2026-11-01", time: "10:00", summary: "Geneza Live – Camera față", description: "Echipa:\nLive: Ana", alarms: [120] }],
      new Date("2026-10-24T10:00:00Z"),
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261101T080000Z");
    expect(ics).toContain(`DTEND:20261101T${String(8 + EVENT_DURATION_MINUTES / 60).padStart(2, "0")}0000Z`);
    expect(ics).toContain("TRIGGER:-PT120M");
    expect(ics).toContain(String.raw`DESCRIPTION:Echipa:\nLive: Ana`);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
});

describe("username", () => {
  it("normalizes to lowercase and trims", () => {
    expect(normalizeUsername("  Ion.Popescu ")).toBe("ion.popescu");
    expect(normalizeUsername("timi_2")).toBe("timi_2");
  });
  it("rejects invalid usernames", () => {
    expect(normalizeUsername("ab")).toBeNull(); // too short
    expect(normalizeUsername("ion popescu")).toBeNull(); // space
    expect(normalizeUsername("ștefan")).toBeNull(); // diacritics
    expect(normalizeUsername("a".repeat(31))).toBeNull(); // too long
  });
});
