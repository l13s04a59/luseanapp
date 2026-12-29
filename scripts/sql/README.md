# DBeaver SQL scripts

Manual equivalents of `migrations/*.sql` for operators applying DDL outside the app.

## Version ids (must match `migrations/` filenames)

| DBeaver script | `schema_migrations.name` |
| --- | --- |
| `010_lusefin_cotas_dbeaver.sql` | `010_lusefin_cotas.sql` |
| `011_portal_tenant_authz_dbeaver.sql` | `011_portal_tenant_authz.sql` |
| `012_widen_cadastro_columns_dbeaver.sql` | `012_widen_cadastro_columns.sql` |
| `013_casarotaria_domain_dbeaver.sql` | `013_casarotaria_domain.sql` |
| `014_casarotaria_movimentos_dbeaver.sql` | `014_casarotaria_movimentos.sql` |
| `015_cdpes_cep_dbeaver.sql` | `015_cdpes_cep.sql` |
| `016_casarotaria_entrada_produto_dbeaver.sql` | `016_casarotaria_entrada_produto.sql` |
| `017_cdpes_cdemp_unique_per_owner_dbeaver.sql` | `017_cdpes_cdemp_unique_per_owner.sql` |
| `018_cdpes_shared_select_rls_dbeaver.sql` | `018_cdpes_shared_select_rls.sql` |
| `019_cdemp_shared_select_rls_dbeaver.sql` | `019_cdemp_shared_select_rls.sql` |
| `020_lusefin_consorcio_gestor_dbeaver.sql` | `020_lusefin_consorcio_gestor.sql` |

Always `INSERT … ON CONFLICT DO NOTHING` into `sfragaadv.schema_migrations` with the **migration filename** (not the `_dbeaver` name). Repair / one-off scripts (`017_repair_*`) must **not** insert a migrations row.

The live app also applies `migrations/*.sql` on first DB connect (`ensureExternalMigrations`) under an advisory lock and `ON CONFLICT DO NOTHING`.
