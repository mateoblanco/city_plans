import { beforeEach, describe, expect, it, vi } from "vitest";

const add = vi.fn();
const track = vi.fn();
vi.mock("@/components/base/Toast/toast-manager", () => ({ showToast: add }));
vi.mock("@/lib/product-analytics/track", () => ({ track }));

const { maybeShowSaveHint, markSaveHintDone, SAVE_HINT_KEY, SAVE_HINT_TEXT } = await import("../save-hint");
const { SAVED_KEY } = await import("../saved");

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const savedValue = (...ids: string[]) => JSON.stringify(ids.map((entry) => ({ id: entry, savedAt: "2026-12-18T00:00:00.000Z" })));

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};

const fail = () => {
  throw new Error("SecurityError");
};
const broken = { getItem: fail, setItem: fail, removeItem: fail };

beforeEach(() => {
  add.mockClear();
  track.mockClear();
});

describe("toast del primer guardado", () => {
  it("sale la primera vez que se guarda, con su evento, y deja la marca", () => {
    const storage = memoryStorage({ [SAVED_KEY]: savedValue(id(1)) });
    maybeShowSaveHint(true, "guide", storage);
    expect(add).toHaveBeenCalledWith({ description: SAVE_HINT_TEXT });
    expect(track).toHaveBeenCalledWith("save_hint_shown", { origin: "guide" });
    expect(storage.data.get(SAVE_HINT_KEY)).toBe("1");
  });

  it("no vuelve a salir al guardar otro ni al sacar y volver a guardar", () => {
    const storage = memoryStorage({ [SAVED_KEY]: savedValue(id(1)) });
    maybeShowSaveHint(true, "search", storage);
    storage.data.set(SAVED_KEY, savedValue(id(2), id(1)));
    maybeShowSaveHint(true, "search", storage);
    storage.data.set(SAVED_KEY, savedValue(id(1)));
    maybeShowSaveHint(true, "search", storage);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it("al sacar no sale ni deja la marca", () => {
    const storage = memoryStorage({ [SAVED_KEY]: savedValue() });
    maybeShowSaveHint(false, "home", storage);
    expect(add).not.toHaveBeenCalled();
    expect(storage.data.has(SAVE_HINT_KEY)).toBe(false);
  });

  it("si ya tenía otros guardados, deja la marca sin mostrarlo", () => {
    const storage = memoryStorage({ [SAVED_KEY]: savedValue(id(2), id(1)) });
    maybeShowSaveHint(true, "direct", storage);
    expect(add).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
    expect(storage.data.get(SAVE_HINT_KEY)).toBe("1");
  });

  it("sin localStorage, o si falla, no sale", () => {
    maybeShowSaveHint(true, "home", null);
    maybeShowSaveHint(true, "home", broken);
    expect(add).not.toHaveBeenCalled();
  });

  it("la bienvenida terminada con lugares deja la marca", () => {
    const storage = memoryStorage({ [SAVED_KEY]: savedValue(id(1)) });
    markSaveHintDone(storage);
    maybeShowSaveHint(true, "home", storage);
    expect(add).not.toHaveBeenCalled();
    expect(() => markSaveHintDone(broken)).not.toThrow();
  });
});
