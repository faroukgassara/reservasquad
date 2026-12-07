-- At most one till session may be open. The app checks before opening, but two requests at the
-- same moment can both pass that check; only the database can refuse the second one.
--
-- This fails if two sessions are open already: close the extra one first.
--   SELECT id, number, "openedAt" FROM "PosSession" WHERE status = 'OPEN';

CREATE UNIQUE INDEX "PosSession_single_open" ON "PosSession" ("status") WHERE "status" = 'OPEN';
