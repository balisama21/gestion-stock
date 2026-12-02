import { createFileRoute } from "@tanstack/react-router";
import { PageLegale } from "../components/landing/PageLegale";
import { CONFIDENTIALITE } from "../components/landing/textesLegaux";
import { optionsPageLegale } from "../components/landing/optionsPageLegale";

export const Route = createFileRoute("/confidentialite")({
  ...optionsPageLegale(CONFIDENTIALITE, "/confidentialite"),
  component: () => <PageLegale texte={CONFIDENTIALITE} />,
});
