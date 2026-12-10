import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePortraitVentes } from "./usePortraitVentes";
import type { PortraitVentesActif } from "./portraitVentes";

const { download, from } = vi.hoisted(() => ({ download: vi.fn(), from: vi.fn() }));
vi.mock("../../lib/supabase", () => ({ supabase: { storage: { from } } }));

const scope = {
  utilisateurId: "a",
  chemin: "11111111-1111-4111-8111-111111111111/habillage/ventes/portrait-v5.webp",
};
const photo = () => ({ data: new Blob(["webp"], { type: "image/webp" }), error: null });
const creerURL = vi.fn();
const revoquerURL = vi.fn();
const decoder = vi.fn();
type Props = { contexte: PortraitVentesActif | undefined };

beforeEach(() => {
  vi.resetAllMocks();
  from.mockReturnValue({ download });
  creerURL.mockReturnValue("blob:photo-privee");
  decoder.mockResolvedValue(undefined);
  vi.stubGlobal("URL", class extends URL {
    static override createObjectURL = creerURL;
    static override revokeObjectURL = revoquerURL;
  });
  vi.stubGlobal("Image", class {
    src = "";
    decode = decoder;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("usePortraitVentes", () => {
  it("ne fait aucune requête sans configuration et n'affiche jamais une erreur de stockage", async () => {
    download.mockResolvedValue({ data: null, error: { message: "not found" } });
    const hook = renderHook<string | undefined, Props>(({ contexte }) => usePortraitVentes(contexte),
      { initialProps: { contexte: undefined } });
    expect(hook.result.current).toBeUndefined();
    expect(from).not.toHaveBeenCalled();
    hook.rerender({ contexte: scope });
    await act(async () => {});
    expect(from).toHaveBeenCalledWith("documents");
    expect(download).toHaveBeenCalledWith(scope.chemin, {}, expect.objectContaining({ cache: "no-store" }));
    expect(creerURL).not.toHaveBeenCalled();
    expect(hook.result.current).toBeUndefined();
  });

  it("retire immédiatement la photo lorsqu'on change de boutique ou de compte", async () => {
    download.mockResolvedValueOnce(photo()).mockResolvedValueOnce({ data: null, error: {} });
    const hook = renderHook<string | undefined, Props>(({ contexte }) => usePortraitVentes(contexte),
      { initialProps: { contexte: scope } });
    await waitFor(() => expect(hook.result.current).toBe("blob:photo-privee"));
    hook.rerender({ contexte: { ...scope, utilisateurId: "b" } });
    expect(hook.result.current).toBeUndefined();
    expect(revoquerURL).toHaveBeenCalledWith("blob:photo-privee");
    hook.rerender({ contexte: undefined });
    expect(hook.result.current).toBeUndefined();
    expect(download).toHaveBeenCalledTimes(2);
  });

  it("ignore la réponse de l'ancienne boutique même si elle arrive en retard", async () => {
    let terminer!: (valeur: ReturnType<typeof photo>) => void;
    download.mockReturnValue(new Promise((resolve) => { terminer = resolve; }));
    const hook = renderHook<string | undefined, Props>(({ contexte }) => usePortraitVentes(contexte),
      { initialProps: { contexte: scope } });
    const signal = download.mock.calls[0][2].signal as AbortSignal;
    hook.rerender({ contexte: undefined });
    await act(async () => terminer(photo()));
    expect(signal.aborted).toBe(true);
    expect(creerURL).not.toHaveBeenCalled();
    expect(hook.result.current).toBeUndefined();
  });

  it("charge la deuxième boutique séparément et efface son portrait à la déconnexion", async () => {
    const seconde = { ...scope, chemin: "22222222-2222-4222-8222-222222222222/habillage/ventes/portrait-v5.webp" };
    let finirAncienne!: (valeur: ReturnType<typeof photo>) => void;
    download
      .mockReturnValueOnce(new Promise((resolve) => { finirAncienne = resolve; }))
      .mockResolvedValueOnce(photo());
    const hook = renderHook<string | undefined, Props>(({ contexte }) => usePortraitVentes(contexte),
      { initialProps: { contexte: scope } });
    const signal = download.mock.calls[0][2].signal as AbortSignal;
    hook.rerender({ contexte: undefined }); // Boutique non ciblée.
    expect(hook.result.current).toBeUndefined();
    expect(signal.aborted).toBe(true);
    expect(download).toHaveBeenCalledTimes(1);
    hook.rerender({ contexte: seconde });
    await waitFor(() => expect(hook.result.current).toBe("blob:photo-privee"));
    expect(download.mock.calls[1][0]).toBe(seconde.chemin);
    await act(async () => finirAncienne(photo()));
    expect(creerURL).toHaveBeenCalledTimes(1);
    hook.rerender({ contexte: undefined }); // Déconnexion.
    expect(hook.result.current).toBeUndefined();
    expect(revoquerURL).toHaveBeenCalledWith("blob:photo-privee");
  });
});
