import { afterEach, describe, expect, it, vi } from "vitest";
import { prechargerImage } from "./prechargerAuRepos";
afterEach(() => vi.unstubAllGlobals());
describe("images spéculatives", () => {
  it.each([{ saveData: true }, { effectiveType: "3g" }, { effectiveType: "2g" }])(
    "épargne le réseau lent %j",
    async (connection) => {
      const image = vi.fn();
      vi.stubGlobal("navigator", { connection });
      vi.stubGlobal("Image", image);
      await prechargerImage("/exemple.png");
      expect(image).not.toHaveBeenCalled();
    },
  );
  it("demande une priorité basse sur une connexion normale", async () => {
    const images: any[] = [];
    vi.stubGlobal("navigator", { connection: { effectiveType: "4g" } });
    vi.stubGlobal(
      "Image",
      class {
        onload?: () => void;
        fetchPriority = "";
        decoding = "";
        constructor() {
          images.push(this);
        }
        set src(_v: string) {
          this.onload?.();
        }
      },
    );
    await prechargerImage("/exemple.png");
    expect(images[0].fetchPriority).toBe("low");
    expect(images[0].decoding).toBe("async");
  });
});
