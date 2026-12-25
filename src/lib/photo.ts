const SIZE = 384;

/** Crops to a square and shrinks it, which also drops location and other hidden data. */
export async function toAvatar(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  // Faces sit in the upper part of a portrait photo, so crop a little above the middle.
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) * 0.35, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.85),
  );
}

export async function uploadAvatar(token: string, photo: Blob): Promise<void> {
  const res = await fetch("/photo", { method: "POST", headers: { "x-player": token }, body: photo });
  if (!res.ok) throw new Error(String(res.status));
}
