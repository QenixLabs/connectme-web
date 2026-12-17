import { beforeEach, describe, expect, it, vi } from "vitest";

const capacitor = vi.hoisted(() => ({ getPlatform: vi.fn() }));

vi.mock("@capacitor/core", () => ({
  Capacitor: capacitor,
}));

import { createCropImageSource } from "./crop-image-source";

describe("createCropImageSource", () => {
  beforeEach(() => {
    capacitor.getPlatform.mockReset();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:crop-source"),
    });
  });

  it("uses the selected File directly in desktop browsers", async () => {
    capacitor.getPlatform.mockReturnValue("web");
    const file = new File(["image bytes"], "photo.png", { type: "image/png" });

    await expect(createCropImageSource(file)).resolves.toBe("blob:crop-source");
    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
  });

  it("copies Android file bytes into an independent Blob", async () => {
    capacitor.getPlatform.mockReturnValue("android");
    const file = new File(["image bytes"], "photo.png", { type: "image/png" });
    const createObjectURL = vi.mocked(URL.createObjectURL);

    await expect(createCropImageSource(file)).resolves.toBe("blob:crop-source");
    const copiedBlob = createObjectURL.mock.calls[0][0] as Blob;
    expect(copiedBlob).not.toBe(file);
    expect(copiedBlob.type).toBe("image/png");
    await expect(copiedBlob.text()).resolves.toBe("image bytes");
  });

  it("surfaces Android file-read errors", async () => {
    capacitor.getPlatform.mockReturnValue("android");
    const file = new File(["image bytes"], "photo.png", { type: "image/png" });
    vi.spyOn(file, "arrayBuffer").mockRejectedValue(new Error("read failed"));

    await expect(createCropImageSource(file)).rejects.toThrow(
      "Could not read the selected image.",
    );
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
