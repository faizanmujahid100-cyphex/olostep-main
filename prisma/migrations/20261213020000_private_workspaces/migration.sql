BEGIN;
-- Pre-account jobs cannot be attributed to individual users. Reserve their
-- original workspace without giving it a usable password on a fresh install.
ALTER TABLE "Owner" ALTER COLUMN "passwordHash" DROP NOT NULL;
INSERT INTO "Owner" ("username") VALUES ('scout') ON CONFLICT ("username") DO NOTHING;
ALTER TABLE "Job" ADD COLUMN "ownerUsername" TEXT;
UPDATE "Job" SET "ownerUsername" = 'scout';
ALTER TABLE "Job" ALTER COLUMN "ownerUsername" SET NOT NULL;
ALTER TABLE "Job" ADD CONSTRAINT "Job_ownerUsername_fkey" FOREIGN KEY ("ownerUsername")
  REFERENCES "Owner"("username") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Job_ownerUsername_createdAt_idx" ON "Job"("ownerUsername","createdAt");
DROP TABLE "Invitation";
COMMIT;
