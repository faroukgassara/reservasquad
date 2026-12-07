-- No two live bookings may overlap in the same room, nor for the same teacher.
-- The app checks this too, but two requests at the same moment can both pass a check;
-- only the database can refuse the second one.
--
-- "Live" = CONFIRMED and not deleted. Ranges include the start and exclude the end, so a booking
-- may begin when the previous one ends.
--
-- This fails if overlapping bookings already exist. Find them with:
--   SELECT a.id, b.id, a."startAt", b."startAt" FROM "Reservation" a JOIN "Reservation" b
--     ON a."roomId" = b."roomId" AND a.id < b.id AND a."startAt" < b."endAt" AND b."startAt" < a."endAt"
--   WHERE a.status = 'CONFIRMED' AND a."deletedAt" IS NULL AND b.status = 'CONFIRMED' AND b."deletedAt" IS NULL;
-- (and the same joining on "professorId").

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_room_no_overlap"
  EXCLUDE USING gist ("roomId" WITH =, tsrange("startAt", "endAt") WITH &&)
  WHERE (status = 'CONFIRMED' AND "deletedAt" IS NULL);

ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_professor_no_overlap"
  EXCLUDE USING gist ("professorId" WITH =, tsrange("startAt", "endAt") WITH &&)
  WHERE (status = 'CONFIRMED' AND "deletedAt" IS NULL AND "professorId" IS NOT NULL);
