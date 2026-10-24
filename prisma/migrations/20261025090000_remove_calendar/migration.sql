-- The calendar feed was removed; drop its per-user secret link token.
DROP INDEX IF EXISTS "User_calendarToken_key";
ALTER TABLE "User" DROP COLUMN IF EXISTS "calendarToken";
