-- Rename the ADMIN role to OWNER.
--
-- Written by hand rather than generated: `prisma migrate dev` needs a shadow
-- database to diff against, which PGlite cannot provide. Applied with
-- `prisma migrate deploy`, which does not.
--
-- RENAME VALUE keeps every existing row valid — no data is rewritten.
ALTER TYPE "Role" RENAME VALUE 'ADMIN' TO 'OWNER';

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'OWNER';
