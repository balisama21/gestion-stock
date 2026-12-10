import { describe, expect, it, vi } from "vitest";
import { regrouperLectures } from "./regrouperLectures";
const defer = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
describe("lectures regroupées", () => {
  it("dix demandes pendant une lecture ne lancent qu'une relecture finale", async () => {
    const gate = defer();
    let version = 0;
    const values: number[] = [];
    const read = vi.fn(async () => {
      const snapshot = version;
      if (values.length === 0) await gate.promise;
      values.push(snapshot);
    });
    const refresh = regrouperLectures(read);
    const first = refresh();
    await Promise.resolve();
    version = 1;
    const others = Array.from({ length: 10 }, () => refresh());
    expect(read).toHaveBeenCalledTimes(1);
    gate.resolve();
    await Promise.all([first, ...others]);
    expect(values).toEqual([0, 1]);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("une autre boutique peut charger sans attendre l'ancienne", async () => {
    const gate = defer();
    const a = regrouperLectures(() => gate.promise);
    const readB = vi.fn(async () => {});
    const b = regrouperLectures(readB);
    const pending = a();
    await b();
    expect(readB).toHaveBeenCalledTimes(1);
    gate.resolve();
    await pending;
  });
  it("reste réessayable après un échec", async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error("réseau")).mockResolvedValue(undefined);
    const refresh = regrouperLectures(read);
    await expect(refresh()).rejects.toThrow("réseau");
    await refresh();
    expect(read).toHaveBeenCalledTimes(2);
  });
});
