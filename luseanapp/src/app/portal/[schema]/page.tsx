import { notFound, redirect } from "next/navigation";
import { CasarotariaCover } from "@/components/casarotaria/CasarotariaCover";
import { LusefinCover } from "@/components/lusefin/LusefinCover";
import { PortalCadastroPanel } from "@/components/PortalCadastroPanel";
import { PortalCasarotariaPanel } from "@/components/PortalCasarotariaPanel";
import { PortalLogoutButton } from "@/components/PortalLogoutButton";
import { PortalLusefinFlow } from "@/components/PortalLusefinFlow";
import { SfragaOverviewPanel } from "@/components/SfragaOverviewPanel";
import { getPortalSchema } from "@/lib/portal-schemas";
import {
  getPortalSession,
  getRequestTenant,
  requirePortalSchemaAccess,
} from "@/lib/portal-auth";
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

  if (schema.id === "casarotaria") {
    const tenant = await getRequestTenant();
    const session = await getPortalSession();
    if (tenant && tenant !== "casarotaria") {
      redirect(`/portal/${tenant}`);
    }
    if (
      session &&
      session.schema === "casarotaria" &&
      (!tenant || session.schema === tenant)
    ) {
      return (
        <main className="cr-page">
          <PortalCasarotariaPanel />
        </main>
      );
    }
    if (session && session.schema !== "casarotaria") {
      redirect(`/portal/${session.schema}`);
    }
    return <CasarotariaCover />;
  }

  if (schema.id === "lusefin") {
    const tenant = await getRequestTenant();
    const session = await getPortalSession();
    if (tenant && tenant !== "lusefin") {
      redirect(`/portal/${tenant}`);
    }
    if (
      session &&
      session.schema === "lusefin" &&
      (!tenant || session.schema === tenant)
    ) {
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
            <PortalLusefinFlow />
            <div className="portal-actions portal-actions-center">
              <PortalLogoutButton redirectTo="/portal/lusefin" />
            </div>
          </section>
        </main>
      );
    }
    if (session && session.schema !== "lusefin") {
      redirect(`/portal/${session.schema}`);
    }
    return <LusefinCover />;
  }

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

        {overview ? <SfragaOverviewPanel overview={overview} /> : null}

        <div className="portal-actions portal-actions-center">
          <PortalLogoutButton />
        </div>
      </section>
    </main>
  );
}
