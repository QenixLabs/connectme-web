import { Capacitor } from "@capacitor/core";

export async function createCropImageSource(file: File): Promise<string> {
  if (Capacitor.getPlatform() !== "android") {
    return URL.createObjectURL(file);
  }

  try {
    const bytes = await file.arrayBuffer();
    const copy = new Blob([bytes], { type: file.type });
    return URL.createObjectURL(copy);
  } catch (error) {
    throw new Error("Could not read the selected image. Please try selecting it again.", {
      cause: error,
    });
  }
}
