CREATE SCHEMA IF NOT EXISTS app;
CREATE TABLE app."DailyPuzzle" (
    day date PRIMARY KEY,
    snapshot text NOT NULL,
    "catalogVersion" text NOT NULL,
    metric text NOT NULL,
    "firstId" text NOT NULL,
    "firstName" text NOT NULL,
    "firstValue" integer NOT NULL,
    "secondId" text NOT NULL,
    "secondName" text NOT NULL,
    "secondValue" integer NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ("firstId" <> "secondId" AND "firstValue" <> "secondValue")
);
