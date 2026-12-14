/**
 * Phone photos run 3 to 12 MB and far more pixels than a model needs to read printed
 * text. Redraw anything that is not a PDF at most 2000 px on the long side as a JPEG.
 * This also turns an iPhone HEIC into something the reader accepts, because the browser
 * decodes it for us. It changes the pixels, not the numbers printed in them.
 */
export async function shrink(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.88));
  } catch {
    return file; // the server checks the bytes and says so if it cannot use them
  }
}
