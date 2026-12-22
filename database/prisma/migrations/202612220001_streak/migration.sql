BEGIN;
ALTER TABLE app."Result" DROP CONSTRAINT "Result_check",
  ADD CONSTRAINT "Result_check" CHECK (
    score BETWEEN 0 AND total AND total >= 1 AND
    CASE WHEN game = 'Higher or Lower' AND detail = 'Streak'
      THEN score = total - 1
      ELSE total <= 10
    END
  );
COMMIT;
