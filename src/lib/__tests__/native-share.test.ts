import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  writeFile: vi.fn(),
  share: vi.fn(),
}));

vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE" },
  Filesystem: { writeFile: mocks.writeFile },
}));

vi.mock("@capacitor/share", () => ({
  Share: { share: mocks.share },
}));

import { shareFileNatively } from "../native-share";

describe("shareFileNatively", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeFile.mockResolvedValue({ uri: "file:///cache/profile.png" });
    mocks.share.mockResolvedValue({ activityType: "whatsapp" });
  });

  it("writes the card to cache and shares it with its caption", async () => {
    await shareFileNatively({
      file: new Blob(["png"], { type: "image/png" }),
      fileName: "morporfiil-talent-profile.png",
      title: "Asha Rao on Morporfiil",
      text: "Check out Asha's portfolio\nhttps://www.morprofiil.in/talent/asha",
    });

    expect(mocks.writeFile).toHaveBeenCalledWith({
      path: "share/morporfiil-talent-profile.png",
      data: btoa("png"),
      directory: "CACHE",
      recursive: true,
    });
    expect(mocks.share).toHaveBeenCalledWith({
      files: ["file:///cache/profile.png"],
      title: "Asha Rao on Morporfiil",
      text: "Check out Asha's portfolio\nhttps://www.morprofiil.in/talent/asha",
      dialogTitle: "Asha Rao on Morporfiil",
    });
  });
});
