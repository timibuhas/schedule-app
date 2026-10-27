import { NextResponse, type NextRequest } from "next/server";
import { runDaily } from "@/lib/notifications";

export const dynamic = "force-dynamic";
// Sending goes one message at a time through the phone gateway; leave room for a busy day.
export const maxDuration = 60;

/**
 * Daily SMS job (Vercel Cron, see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * Sends nothing unless SMS are switched on in Admin → SMS.
 * Optional query: ?dryRun=1 (send nothing) and ?today=YYYY-MM-DD (simulate another day, dry run only).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const today = req.nextUrl.searchParams.get("today") ?? undefined;
  if (today && (!dryRun || !/^\d{4}-\d{2}-\d{2}$/.test(today))) {
    return NextResponse.json({ error: "today requires dryRun=1 and YYYY-MM-DD" }, { status: 400 });
  }

  const result = await runDaily({ today, dryRun });
  return NextResponse.json({
    today: result.today,
    smsEnabled: result.smsEnabled,
    count: result.results.length,
    results: result.results.map(({ type, name, status }) => ({ type, name, status })),
  });
}
