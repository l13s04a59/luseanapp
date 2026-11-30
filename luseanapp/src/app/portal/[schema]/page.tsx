import { notFound } from "next/navigation";
import { PortalCadastroPanel } from "@/components/PortalCadastroPanel";
import { PortalLogoutButton } from "@/components/PortalLogoutButton";
import { PortalLusefinPanel } from "@/components/PortalLusefinPanel";
import { SfragaOverviewPanel } from "@/components/SfragaOverviewPanel";
import { getPortalSchema } from "@/lib/portal-schemas";
import { requirePortalSchemaAccess } from "@/lib/portal-auth";
import { getSfragaOverview } from "@/lib/portal-sfraga-overview";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ schema: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { schema: id } = await params;
  const schema = getPortalSchema(id);
  if (!schema) {
    return { title: "Sistema não encontrado — LUSEAN SISTEMAS" };
  }
  return {
    title: `${schema.label} — LUSEAN SISTEMAS`,
    description: `Ambiente selecionado: schema ${schema.id}`,
  };
}

export default async function PortalSchemaPage({ params }: PageProps) {
  const { schema: id } = await params;
  const schema = getPortalSchema(id);
  if (!schema) notFound();

  const session = await requirePortalSchemaAccess(schema.id);

  const overview =
    schema.hasDataPreview && schema.id === "sfragaadv"
      ? await getSfragaOverview()
      : null;

  return (
    <main className="portal">
      <section className="portal-hero portal-hero-wide">
        <p className="portal-eyebrow">Ambiente liberado</p>
        <h1 className="portal-brand portal-brand-sm">{schema.label}</h1>
        <p className="portal-lead">
          Schema <code className="portal-schema-code">{schema.id}</code>
          {" · "}
          usuário <code className="portal-schema-code">{session.login}</code>
        </p>

        <PortalCadastroPanel schema={schema.id} schemaLabel={schema.label} />

        {schema.id === "lusefin" ? <PortalLusefinPanel /> : null}

        {overview ? <SfragaOverviewPanel overview={overview} /> : null}

        <div className="portal-actions portal-actions-center">
          <PortalLogoutButton />
        </div>
      </section>
    </main>
  );
}
