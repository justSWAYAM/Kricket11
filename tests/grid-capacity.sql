CREATE ROLE cricket_api LOGIN PASSWORD 'load-only';
CREATE SCHEMA app;
GRANT USAGE ON SCHEMA app TO cricket_api;
