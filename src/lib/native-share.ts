import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";

  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }

  if (typeof btoa !== "function") {
    throw new Error("Base64 encoding is not available in this environment");
  }

  return btoa(binary);
}

export async function shareFileNatively({
  file,
  fileName,
  title,
  text,
}: {
  file: Blob;
  fileName: string;
  title: string;
  text: string;
}): Promise<void> {
  const data = await blobToBase64(file);
  const { uri } = await Filesystem.writeFile({
    path: `share/${fileName}`,
    data,
    directory: Directory.Cache,
    recursive: true,
  });

  await Share.share({
    files: [uri],
    title,
    text,
    dialogTitle: title,
  });
}
