-- DBeaver equivalent of migrations/020_lusefin_consorcio_gestor.sql
-- Apply the migration file, then record the version with the app filename
-- (never the _dbeaver name). Do not run this against production until the
-- matching application code is deployed.

-- Paste or \i the contents of migrations/020_lusefin_consorcio_gestor.sql first.

INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('020_lusefin_consorcio_gestor.sql')
ON CONFLICT DO NOTHING;
