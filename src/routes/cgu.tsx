import { createFileRoute } from "@tanstack/react-router";
import { PageLegale } from "../components/landing/PageLegale";
import { CGU } from "../components/landing/textesLegaux";
import { optionsPageLegale } from "../components/landing/optionsPageLegale";

export const Route = createFileRoute("/cgu")({
  ...optionsPageLegale(CGU, "/cgu"),
  component: () => <PageLegale texte={CGU} />,
});
