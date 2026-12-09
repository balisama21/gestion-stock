import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { canAutoFocusInput, focusInputIfAppropriate } from "./inputFocus";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../components/ui/dialog";

const device = (mobile: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: mobile, addEventListener() {}, removeEventListener() {} })),
  );
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Form() {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} aria-label="Nom" autoFocus={canAutoFocusInput()} />
      <button onClick={() => focusInputIfAppropriate(ref.current)}>Réinitialiser</button>
    </>
  );
}

describe("clavier à l'initiative de l'utilisateur", () => {
  it("sur mobile, ni ouverture ni réinitialisation ne sélectionnent un champ", () => {
    device(true);
    render(<Form />);
    const input = screen.getByRole("textbox");
    expect(document.activeElement).not.toBe(input);
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    expect(document.activeElement).not.toBe(input);
    input.focus();
    fireEvent.change(input, { target: { value: "Texte saisi" } });
    expect(document.activeElement).toBe(input);
    expect((input as HTMLInputElement).value).toBe("Texte saisi");
  });
  it("sur ordinateur, garde le focus automatique et celui après réinitialisation", () => {
    device(false);
    render(<Form />);
    const input = screen.getByRole("textbox");
    expect(document.activeElement).toBe(input);
    screen.getByRole("button").focus();
    fireEvent.click(screen.getByRole("button"));
    expect(document.activeElement).toBe(input);
  });
  it("une fenêtre tactile reçoit le focus sur son panneau accessible, pas sur le premier champ", async () => {
    device(true);
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Ajouter</DialogTitle>
          <DialogDescription>Exemple fictif</DialogDescription>
          <input aria-label="Nom" />
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("dialog")));
    expect(document.activeElement).not.toBe(screen.getByRole("textbox"));
  });
});
