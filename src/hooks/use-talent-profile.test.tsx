// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  uploadProfilePhoto: vi.fn(),
  uploadBanner: vi.fn(),
}));

vi.mock("@/lib/api/talent", () => ({
  talentApi: {
    uploadProfilePhoto: mocks.uploadProfilePhoto,
    uploadBanner: mocks.uploadBanner,
  },
}));

import {
  talentProfileKeys,
  useUploadTalentBanner,
  useUploadTalentPhoto,
} from "@/hooks/use-talent-profile";

describe("talent profile media upload hooks", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("refreshes the saved profile and completeness after uploading a photo", async () => {
    mocks.uploadProfilePhoto.mockResolvedValue({
      relativePath: "talents/user/profile-photo.jpg",
      signedUrl: "https://api.example/files/photo",
    });
    const client = new QueryClient();
    const invalidateQueries = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useUploadTalentPhoto(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(
        new File(["photo"], "profile-photo.jpg", { type: "image/jpeg" }),
      );
    });

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: talentProfileKeys.myProfile(),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: talentProfileKeys.completeness(),
    });
  });

  it("refreshes the saved profile after uploading a banner", async () => {
    mocks.uploadBanner.mockResolvedValue({
      relativePath: "talents/user/banner.jpg",
      signedUrl: "https://api.example/files/banner",
    });
    const client = new QueryClient();
    const invalidateQueries = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useUploadTalentBanner(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(
        new File(["banner"], "banner.jpg", { type: "image/jpeg" }),
      );
    });

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: talentProfileKeys.myProfile(),
    });
  });
});
