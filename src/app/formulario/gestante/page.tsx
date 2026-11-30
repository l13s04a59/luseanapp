import { IntakeForm } from "@/components/IntakeForm";

export const metadata = {
  title: "Direito da Gestante — SFraga Advocacia",
};

export default function GestantePage() {
  return (
    <main>
      <IntakeForm source="gestante" />
    </main>
  );
}
