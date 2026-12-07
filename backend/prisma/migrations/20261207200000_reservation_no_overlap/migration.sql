-- No two live bookings may overlap in the same room, nor for the same teacher.
-- The app checks this too, but two requests at the same moment can both pass a check;
-- only the database can refuse the second one.
--
-- Implemented with a BEFORE trigger (no btree_gist / CREATE EXTENSION). Concurrent
-- writers lock the Room / Professor row first so the check cannot race.
--
-- "Live" = CONFIRMED and not deleted. Ranges include the start and exclude the end, so a booking
-- may begin when the previous one ends.
--
-- This fails if overlapping bookings already exist. Find them with:
--   SELECT a.id, b.id, a."startAt", b."startAt" FROM "Reservation" a JOIN "Reservation" b
--     ON a."roomId" = b."roomId" AND a.id < b.id AND a."startAt" < b."endAt" AND b."startAt" < a."endAt"
--   WHERE a.status = 'CONFIRMED' AND a."deletedAt" IS NULL AND b.status = 'CONFIRMED' AND b."deletedAt" IS NULL;
-- (and the same joining on "professorId").

CREATE OR REPLACE FUNCTION "Reservation_refuse_overlap"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Soft-deleted / non-confirmed rows do not block the calendar.
  IF NEW.status IS DISTINCT FROM 'CONFIRMED' OR NEW."deletedAt" IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Serialize writers for this room (and teacher) before reading overlaps.
  PERFORM 1 FROM "Room" WHERE id = NEW."roomId" FOR UPDATE;
  IF NEW."professorId" IS NOT NULL THEN
    PERFORM 1 FROM "Professor" WHERE id = NEW."professorId" FOR UPDATE;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "Reservation" r
    WHERE r."roomId" = NEW."roomId"
      AND r.status = 'CONFIRMED'
      AND r."deletedAt" IS NULL
      AND r.id IS DISTINCT FROM NEW.id
      AND r."startAt" < NEW."endAt"
      AND NEW."startAt" < r."endAt"
  ) THEN
    RAISE EXCEPTION 'conflicting key value violates exclusion constraint "Reservation_room_no_overlap"'
      USING ERRCODE = '23P01';
  END IF;

  IF NEW."professorId" IS NOT NULL AND EXISTS (
    SELECT 1
    FROM "Reservation" r
    WHERE r."professorId" = NEW."professorId"
      AND r.status = 'CONFIRMED'
      AND r."deletedAt" IS NULL
      AND r.id IS DISTINCT FROM NEW.id
      AND r."startAt" < NEW."endAt"
      AND NEW."startAt" < r."endAt"
  ) THEN
    RAISE EXCEPTION 'conflicting key value violates exclusion constraint "Reservation_professor_no_overlap"'
      USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "Reservation_refuse_overlap" ON "Reservation";

CREATE TRIGGER "Reservation_refuse_overlap"
  BEFORE INSERT OR UPDATE OF "roomId", "professorId", "startAt", "endAt", status, "deletedAt"
  ON "Reservation"
  FOR EACH ROW
  EXECUTE PROCEDURE "Reservation_refuse_overlap"();
