# Hostinger — app-lusean

Pasta estática para o site / app Hostinger chamado **app-lusean**.

## Conteúdo

```
hostinger/app-lusean/
  index.html          → LUSEAN SISTEMAS (tela de login — espelho UI)
  styles.css
  casarotaria/        → placeholder schema casarotaria
  sfragaadv/          → placeholder (dados reais só na app Next)
  lusefin/            → placeholder schema lusefin
```

## Upload (site name: app-lusean)

1. No hPanel Hostinger, use o site/app **app-lusean** (ou crie um site com esse nome).
2. **Arquivos** → **Gerenciador de arquivos** → pasta do site (ex. `public_html`).
3. Envie o conteúdo de `hostinger/app-lusean/`.
4. Abra a URL do site e confira a tela de login (campos desabilitados no estático).

MVP estática: sem Node e sem `LUSEAN_URL`. Login real, cookie de sessão e prévia de
dados (pessoas via `sfragaadv.pessoa`) rodam na app Next (`/portal`) com o secret
`LUSEAN_URL` no servidor — nunca no HTML/JS do browser.

**Produção multi-tenant (VPS / EasyPanel):** o app Node único deriva o schema do
Host (`{schema}.lusean.com.br` → `casarotaria` | `sfragaadv` | `lusefin`). Cookie
host-only (sem `Domain=.lusean.com.br`). Em hosts sem label de tenant (ex.
`localhost`, `*.apps.grok.bot`) o comportamento legado permanece. Esta pasta
estática **não** é o deploy real do portal.

Build EasyPanel/Nixpacks: `npm run build` só faz `next build` (sem Postgres no
Docker build). Depois do deploy, com `LUSEAN_URL` no serviço, rode uma vez
`npm run migrate`.

Detalhes: Project store `docs/portal-esquemas.md`, `docs/portal-primeiro-login.md`
e `docs/hostinger-subdominios-plan.md`.
