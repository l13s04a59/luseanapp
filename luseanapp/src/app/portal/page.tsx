import { redirect } from "next/navigation";
import { PortalLoginForm } from "@/components/PortalLoginForm";
import { getPortalSession, getRequestTenant } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "LUSEAN SISTEMAS — Entrar",
  description: "Login do portal LUSEAN SISTEMAS.",
};

type PageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default async function PortalPage({ searchParams }: PageProps) {
  const tenant = await getRequestTenant();
  const session = await getPortalSession();
  // Cover login lives on the module path (cover + app).
  if (tenant === "casarotaria" || tenant === "lusefin") {
    redirect(`/portal/${tenant}`);
  }
  // On tenant hosts, only follow a session that matches the Host schema.
  if (session && (!tenant || session.schema === tenant)) {
    redirect(`/portal/${session.schema}`);
  }

  const params = await searchParams;
  const nextCandidate =
    typeof params.next === "string" && params.next.startsWith("/portal/")
      ? params.next
      : null;
  const nextPath =
    nextCandidate &&
    (!tenant ||
      nextCandidate === `/portal/${tenant}` ||
      nextCandidate === `/portal/${tenant}/`)
      ? nextCandidate
      : null;

  return (
    <main className="portal">
      <section className="portal-hero portal-hero-center">
        <h1 className="portal-brand">LUSEAN SISTEMAS</h1>
        <p className="portal-lead">
          Entre com seu login. Após autenticar, o portal abre somente o sistema
          liberado para a sua conta (um schema por sessão).
        </p>

        <PortalLoginForm nextPath={nextPath} />

        <p className="portal-foot">
          Conexão via <code>LUSEAN_URL</code>. Sem seletor aberto dos três
          sistemas — o schema vem de <code>schema_permitido</code>.
        </p>
      </section>
    </main>
  );
}
