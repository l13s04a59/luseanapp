# LuseanApp

Monorepo / app Next.js (App Router) do **LUSEAN SISTEMAS**: portal multi-esquema com cadastros compartilhados (`public`) e módulos por schema PostgreSQL.

| Schema | Produto |
|--------|---------|
| `casarotaria` | Casa Rotária |
| `sfragaadv` | SFraga Advocacia (formulários de intake + prévia) |
| `lusefin` | Lusean Finanças |

`public` guarda o que é comum às três (ex.: `app_user`, `cdpes`, `cdemp`). Cada schema tem vínculos (`pessoa`, `empresa`) e, no caso SFraga, tabelas próprias (`reclamante`).

## Rotas

- `/` — entrada dos formulários SFraga (vertical advocacia)
- `/portal` — **LUSEAN SISTEMAS** (login; redireciona só ao `schema_permitido`). No host `casarotaria`, redireciona para `/portal/casarotaria`. No host `lusefin`, redireciona para `/portal/lusefin`.
- `/portal/casarotaria` — página de rosto (login) sem sessão; com sessão `casarotaria`, o app Casa Rotária
- `/portal/lusefin` — página de rosto (login) sem sessão; com sessão `lusefin`, o app LuseFin (cotas etc.)
- `/portal/sfragaadv` — cadastro de pessoas/empresas (+ prévia em sfragaadv)
- `/formulario/trabalhista`, `/formulario/gestante` — intake SFraga → `sfragaadv.reclamante`
- `/obrigado` — confirmação após envio

## Desenvolvimento

```bash
cp .env.example .env.local
# prefer LUSEAN_URL; set sslmode=require (TLS) or disable only if the server rejects SSL
npm install
npm run dev
```

Preferir `LUSEAN_URL` (Postgres lusean). Sem URL externa válida, o envio usa PGlite em memória (demo local).

### Build e migração (EasyPanel / Nixpacks)

`npm run build` executa só `next build` — o Docker build **não** precisa de Postgres. Depois do deploy, com `LUSEAN_URL` definido no serviço, rode **uma vez**:

```bash
npm run migrate
```

A lógica de `scripts/migrate.mjs` continua a mesma; o app também aplica migrações no primeiro connect.

### Portal — LUSEAN SISTEMAS

UI em português. Login em `public.app_user` (bcrypt); a sessão carrega um único `schema_permitido` (`sfragaadv` | `lusefin` | `casarotaria`). Cadastros de pessoas/empresas nos três ambientes; prévia extra só em SFRAGA ADVOCACIA.

Primeiro usuário: `scripts/create-app-user.mjs` (bcrypt via env). Ver Project store `docs/portal-primeiro-login.md`.

### Host / subdomínio (tenant)

Em `{schema}.lusean.com.br` o portal amarra Host ↔ `schema_permitido` (login e middleware). Cookies continuam host-only. Em hosts sem tenant (ex. `luseanapp.apps.grok.bot`, `localhost`) o comportamento atual permanece. Ver `src/lib/tenant-host.ts` e Project store `docs/hostinger-subdominios-plan.md`.

### Hostinger (estático) — site **app-lusean**

Pasta `hostinger/app-lusean/` (HTML/CSS) espelha a tela de login (sem auth real). Passo a passo: `hostinger/README.md` e Project store `docs/portal-esquemas.md`.

O app Next completo (formulários + API + portal) continua em Node (Cursor Apps / VPS). Não use `output: 'export'` no Next raiz — as rotas `/api/*` quebrariam.

### Nome do repositório

Repositório GitHub: [`l13s04a59/luseanapp`](https://github.com/l13s04a59/luseanapp). Schemas Postgres **não** são renomeados. Ver Project store `docs/luseanapp-rename.md`.

Documentação: Project store `docs/formularios-intake.md`, `docs/portal-esquemas.md`, `docs/multi-tenant-pessoas-acesso.md`, `docs/portal-primeiro-login.md`, `docs/public-shared-tables.md`.
