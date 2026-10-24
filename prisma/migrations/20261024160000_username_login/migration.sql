-- Usernames replace phone numbers for login.
ALTER TABLE "User" ADD COLUMN "username" TEXT;

-- Existing accounts: the (single) admin becomes "admin"; members get "u" + their phone digits
-- and can change it in Profil.
UPDATE "User" SET "username" = 'admin'
WHERE "id" = (SELECT "id" FROM "User" WHERE "role" = 'ADMIN' ORDER BY "createdAt" LIMIT 1);
UPDATE "User" SET "username" = 'u' || regexp_replace("phone", '\D', '', 'g') WHERE "username" IS NULL;

ALTER TABLE "User" ALTER COLUMN "username" SET NOT NULL;
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- Phone becomes optional.
ALTER TABLE "User" ALTER COLUMN "phone" DROP NOT NULL;
