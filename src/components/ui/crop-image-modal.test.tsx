// @vitest-environment jsdom

import type { ReactNode } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class ControlledImage {
  static instances: ControlledImage[] = [];
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = "";

  constructor() {
    ControlledImage.instances.push(this);
  }
}

vi.mock("@/components/ui/dialog", () => {
  const PassThrough = ({ children }: { children: ReactNode }) => (
    <>{children}</>
  );
  return {
    Dialog: PassThrough,
    DialogContent: PassThrough,
    DialogDescription: PassThrough,
    DialogFooter: PassThrough,
    DialogHeader: PassThrough,
    DialogTitle: PassThrough,
  };
});

vi.mock("react-easy-crop", async () => {
  const { useEffect } = await import("react");
  function MockCropper({
    onMediaLoaded,
    onCropComplete,
  }: {
    onMediaLoaded?: () => void;
    onCropComplete?: (
      area: unknown,
      pixels: { x: number; y: number; width: number; height: number },
    ) => void;
  }) {
    useEffect(() => {
      onMediaLoaded?.();
      onCropComplete?.({}, { x: 0, y: 0, width: 100, height: 100 });
    }, [onCropComplete, onMediaLoaded]);
    return <div data-testid="image-cropper" />;
  }

  return {
    default: MockCropper,
  };
});

import { CropImageModal } from "@/components/ui/crop-image-modal";

describe("CropImageModal", () => {
  beforeEach(() => {
    ControlledImage.instances = [];
    vi.stubGlobal("Image", ControlledImage);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("waits for the selected image to load before mounting the cropper", async () => {
    const { getByRole, queryByTestId } = render(
      <CropImageModal
        open
        onOpenChange={vi.fn()}
        imageSrc="blob:test-image"
        onCropped={vi.fn()}
      />,
    );

    expect(queryByTestId("image-cropper")).toBeNull();
    expect(
      (getByRole("button", { name: "Crop & Use" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    act(() => ControlledImage.instances[0].onload?.());

    await waitFor(() => {
      expect(queryByTestId("image-cropper")).not.toBeNull();
      expect(
        (getByRole("button", { name: "Crop & Use" }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });
  });

  it("shows a clear error if the selected image cannot be decoded", async () => {
    const { getByRole, queryByTestId } = render(
      <CropImageModal
        open
        onOpenChange={vi.fn()}
        imageSrc="blob:invalid-image"
        onCropped={vi.fn()}
      />,
    );

    act(() => ControlledImage.instances[0].onerror?.());

    expect(await getByRole("alert").textContent).toContain(
      "Could not load this image.",
    );
    expect(queryByTestId("image-cropper")).toBeNull();
  });
});
