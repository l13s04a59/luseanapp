-- Defense in depth: schema link tables only visible when app.portal_schema matches.
-- App sets SET LOCAL via set_config('app.portal_schema', …, true) per portal request.
-- FORCE so the table owner (typical LUSEAN_URL role) cannot bypass.

DO $$
DECLARE
  sch text;
BEGIN
  FOREACH sch IN ARRAY ARRAY['sfragaadv', 'lusefin', 'casarotaria']
  LOOP
    EXECUTE format('ALTER TABLE %I.pessoa ENABLE ROW LEVEL SECURITY', sch);
    EXECUTE format('ALTER TABLE %I.pessoa FORCE ROW LEVEL SECURITY', sch);
    EXECUTE format('DROP POLICY IF EXISTS pessoa_portal_schema ON %I.pessoa', sch);
    EXECUTE format(
      'CREATE POLICY pessoa_portal_schema ON %I.pessoa
         FOR ALL
         USING (current_setting(''app.portal_schema'', true) = %L)
         WITH CHECK (current_setting(''app.portal_schema'', true) = %L)',
      sch, sch, sch
    );

    EXECUTE format('ALTER TABLE %I.empresa ENABLE ROW LEVEL SECURITY', sch);
    EXECUTE format('ALTER TABLE %I.empresa FORCE ROW LEVEL SECURITY', sch);
    EXECUTE format('DROP POLICY IF EXISTS empresa_portal_schema ON %I.empresa', sch);
    EXECUTE format(
      'CREATE POLICY empresa_portal_schema ON %I.empresa
         FOR ALL
         USING (current_setting(''app.portal_schema'', true) = %L)
         WITH CHECK (current_setting(''app.portal_schema'', true) = %L)',
      sch, sch, sch
    );
  END LOOP;
END $$;
