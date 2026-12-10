-- Opening hours shown in the student space: the normal week, dated seasons and closed days.
CREATE TABLE "OpeningSchedule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE,
    "endDate" DATE,
    "week" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpeningSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OpeningClosure" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "endDate" DATE,
    "note" TEXT,

    CONSTRAINT "OpeningClosure_pkey" PRIMARY KEY ("id")
);
