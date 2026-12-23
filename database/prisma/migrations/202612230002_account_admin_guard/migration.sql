BEGIN;
GRANT INSERT (admin) ON app."Account" TO cricket_api;
CREATE FUNCTION app.guard_account_admin() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.admin AND current_user = 'cricket_api' THEN
    RAISE EXCEPTION 'admin accounts must be granted by an operator';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER account_admin_guard
  BEFORE INSERT ON app."Account"
  FOR EACH ROW EXECUTE FUNCTION app.guard_account_admin();
COMMIT;
