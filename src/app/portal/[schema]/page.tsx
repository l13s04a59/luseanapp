import Image from "next/image";
import { notFound } from "next/navigation";
import { PortalCadastroPanel } from "@/components/PortalCadastroPanel";
import { PortalCasarotariaPanel } from "@/components/PortalCasarotariaPanel";
import { PortalLogoutButton } from "@/components/PortalLogoutButton";
import { PortalLusefinFlow } from "@/components/PortalLusefinFlow";
import { SfragaOverviewPanel } from "@/components/SfragaOverviewPanel";
import { getPortalSchema } from "@/lib/portal-schemas";
import { requirePortalSchemaAccess } from "@/lib/portal-auth";
import { getSfragaOverview } from "@/lib/portal-sfraga-overview";

export const dynamic = "force-dynamic";

const ROTARY_ICON = "/casarotaria/rotary-icon.jpg";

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
    ...(schema.id === "casarotaria"
      ? { icons: { icon: ROTARY_ICON, apple: ROTARY_ICON } }
      : {}),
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
        {schema.id === "casarotaria" ? (
          <div className="portal-brand-row">
            <Image
              src={ROTARY_ICON}
              alt="Rotary International"
              width={56}
              height={56}
              className="portal-brand-icon"
              priority
            />
            <h1 className="portal-brand portal-brand-sm">{schema.label}</h1>
          </div>
        ) : (
          <h1 className="portal-brand portal-brand-sm">{schema.label}</h1>
        )}
        <p className="portal-lead">
          Schema <code className="portal-schema-code">{schema.id}</code>
          {" · "}
          usuário <code className="portal-schema-code">{session.login}</code>
        </p>

        {schema.id === "lusefin" ? (
          <PortalLusefinFlow />
        ) : schema.id === "casarotaria" ? (
          <PortalCasarotariaPanel />
        ) : (
          <PortalCadastroPanel schema={schema.id} schemaLabel={schema.label} />
        )}

        {overview ? <SfragaOverviewPanel overview={overview} /> : null}

        <div className="portal-actions portal-actions-center">
          <PortalLogoutButton />
        </div>
      </section>
    </main>
  );
}
