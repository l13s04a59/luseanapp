import { IntakeForm } from "@/components/IntakeForm";

export const metadata = {
  title: "Direito Trabalhista — SFraga Advocacia",
};

export default function TrabalhistaPage() {
  return (
    <main>
      <IntakeForm source="trabalhista" />
    </main>
  );
}
