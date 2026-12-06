-- Pass journalier numbers. Kept off Subscription_number_seq so a 1-day pass
-- does not consume the next abonnement number (S#####).
CREATE SEQUENCE "DayPass_number_seq" AS INTEGER START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

-- Existing 1-day passes already took S##### values. Move them to the P##### range
-- and point the abonnement sequence at the last real abonnement.
WITH moved AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY number) AS seq
  FROM "Subscription"
  WHERE duration = 1 AND unit = 'DAY' AND number < 9000000
)
UPDATE "Subscription" AS s
SET number = 9000000 + moved.seq
FROM moved
WHERE s.id = moved.id;

SELECT setval(
  '"DayPass_number_seq"',
  GREATEST((SELECT COUNT(*) FROM "Subscription" WHERE number >= 9000000), 1),
  (SELECT COUNT(*) FROM "Subscription" WHERE number >= 9000000) > 0
);

SELECT setval(
  '"Subscription_number_seq"',
  COALESCE((SELECT MAX(number) FROM "Subscription" WHERE number < 9000000), 1),
  (SELECT MAX(number) FROM "Subscription" WHERE number < 9000000) IS NOT NULL
);
