import type { Position } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { autofill, type OpenSlot } from "./autofill";
import { addMonths, todayKey } from "./dates";
import { adminAlertDate, adminAlertMessage, reminderDates, reminderMessage, warningMessage, warningMonths } from "./notify-rules";
import { localPhone, normalizePhone } from "./phone";
import { POSITIONS } from "./positions";
import { addToCount, cameraMaxFor, computeQuota, emptyCount, isCameraInRotation, signUpBlockReason, type MemberCount } from "./quota";
import { freeLiveSlots, isMonthVisible, memberMonths, type ServiceView } from "./schedule";
import { toGsm } from "./sms";
import { decryptFromGateway, encryptForGateway } from "./sms-crypto";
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
  it("releases the reserved Live shifts once Live is full, so the member can still reach the minimum", () => {
    const q = computeQuota(10, 8, 4); // 5 shifts each, Live 2-3: others can take 3 + 3 + 3, leaving only 1
    expect(q).toMatchObject({ min: 5, max: 5, directorMin: 2, directorMax: 3 });
    expect(signUpBlockReason(cnt(1, 1, 1, 1), "CAMERA_1", q, true, 1)).toMatch(/Alege poziția Live/);
    expect(signUpBlockReason(cnt(1, 1, 1, 1), "CAMERA_1", q, true, 0)).toBeNull();
    expect(signUpBlockReason(cnt(1, 2, 1, 1), "CAMERA_2", q, true, 0)).toMatch(/maxim de ture pe lună/);
    expect(signUpBlockReason(cnt(0, 2, 2, 1), "CAMERA_3", q, true, 0)).toMatch(/maxim de ture pe lună/);
  });
  it("counts only the Live positions the member can still take", () => {
    const service = (id: string, date: string, liveUser: string | null, cameraUser: string | null): ServiceView => ({
      id, date, time: "10:00", note: null,
      slots: [
        { position: "DIRECTOR", assignment: liveUser ? { id: `${id}-l`, userId: liveUser, userName: liveUser, byAdmin: false } : null },
        { position: "CAMERA_1", assignment: cameraUser ? { id: `${id}-c`, userId: cameraUser, userName: cameraUser, byAdmin: false } : null },
      ],
    });
    const services = [
      service("past", "2026-11-01", null, null),
      service("taken", "2026-11-15", "other", null),
      service("mine", "2026-11-15", null, "me"),
      service("open", "2026-11-22", null, "other"),
    ];
    expect(freeLiveSlots(services, "me", "2026-11-10")).toBe(1);
    expect(freeLiveSlots(services, "other", "2026-11-10")).toBe(1);
    expect(freeLiveSlots(services, "me", "2026-10-30")).toBe(2);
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
  it("warns about the current month, and the next only when it is shown", () => {
    expect(warningMonths("2026-11-03", false)).toEqual(["2026-11"]);
    expect(warningMonths("2026-11-17", false)).toEqual(["2026-11"]);
    expect(warningMonths("2026-11-20", false)).toEqual([]);
    expect(warningMonths("2026-11-27", true)).toEqual(["2026-12"]);
    expect(warningMonths("2026-12-20", true)).toEqual(["2027-01"]);
    expect(warningMonths("2026-11-06", true)).toEqual([]);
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

describe("month visibility", () => {
  it("shows the current month by default and future months only when switched on", () => {
    expect(memberMonths("2026-11-10", {})).toEqual(["2026-11"]);
    expect(memberMonths("2026-10-24", { "2026-11": true })).toEqual(["2026-10", "2026-11"]);
    expect(memberMonths("2026-12-25", { "2027-01": true, "2027-02": true })).toEqual(["2026-12", "2027-01", "2027-02"]);
  });
  it("never shows past months, and lets the admin hide any month", () => {
    expect(memberMonths("2026-12-01", { "2026-11": true })).toEqual(["2026-12"]);
    expect(memberMonths("2026-11-10", { "2026-11": false })).toEqual([]);
    expect(memberMonths("2026-11-10", { "2026-11": false, "2026-12": true })).toEqual(["2026-12"]);
    expect(isMonthVisible("2026-12", "2026-11-10", { "2026-12": false })).toBe(false);
    expect(isMonthVisible("2026-12", "2026-12-01", {})).toBe(true); // becomes current: shown automatically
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

describe("SMS gateway encryption", () => {
  const phrase = "fraza-secreta-de-test";
  it("uses the documented format", () => {
    const enc = encryptForGateway("+40722123456", phrase);
    expect(enc).toMatch(/^\$aes-256-cbc\/pbkdf2-sha1\$i=100000\$[A-Za-z0-9+/]+=*\$[A-Za-z0-9+/]+=*$/);
    expect(Buffer.from(enc.split("$")[3], "base64")).toHaveLength(16); // 16-byte salt (also the IV)
  });
  it("decrypts back to the original, with a fresh salt every time", () => {
    const text = "Atentie Ion: ai 1/4 ture obligatorii in noiembrie.";
    const a = encryptForGateway(text, phrase);
    const b = encryptForGateway(text, phrase);
    expect(a).not.toBe(b);
    expect(decryptFromGateway(a, phrase)).toBe(text);
    expect(decryptFromGateway(b, phrase)).toBe(text);
  });
  it("cannot be read with a different passphrase", () => {
    const enc = encryptForGateway("+40722123456", phrase);
    expect(() => {
      // A wrong key almost always breaks the padding; if not, it yields garbage.
      if (decryptFromGateway(enc, "alta-fraza") === "+40722123456") throw new Error("decrypted!");
      throw new Error("garbage");
    }).toThrow();
  });
});
