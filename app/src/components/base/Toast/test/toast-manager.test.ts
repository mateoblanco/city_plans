import { describe, expect, it, vi } from "vitest";
import { connectToaster, hasPendingToasts, onToastRequested, showToast } from "../toast-manager";

describe("cola de toasts", () => {
  it("antes del Toaster espera y lo pide; al conectarse lo recibe, y después van directo", () => {
    const requested = vi.fn();
    const stop = onToastRequested(requested);
    showToast({ description: "uno" });
    expect(requested).toHaveBeenCalledTimes(1);
    expect(hasPendingToasts()).toBe(true);

    const deliver = vi.fn();
    const disconnect = connectToaster(deliver);
    expect(deliver).toHaveBeenCalledWith({ description: "uno" });
    expect(hasPendingToasts()).toBe(false);

    showToast({ description: "dos" });
    expect(deliver).toHaveBeenLastCalledWith({ description: "dos" });
    expect(requested).toHaveBeenCalledTimes(1);

    disconnect();
    stop();
    showToast({ description: "tres" });
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(hasPendingToasts()).toBe(true);
  });
});
