/** Ubah berkas gambar apa pun yang bisa dibaca browser (JPG, PNG, WebP, GIF, ...) menjadi Blob WebP,
 *  diperkecil agar sisi terpanjang <= maks piksel. Orientasi EXIF dari kamera ponsel diterapkan. */
export async function keWebp(file, { maks = 800, mutu = 0.82 } = {}) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Gambar tidak dapat dibaca. Gunakan JPG, PNG, atau WebP.");
  }
  const skala = Math.min(1, maks / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * skala));
  c.height = Math.max(1, Math.round(bmp.height * skala));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  const blob = await new Promise((r) => c.toBlob(r, "image/webp", mutu));
  if (!blob || blob.type !== "image/webp")
    throw new Error(
      "Browser ini tidak bisa mengubah gambar ke WebP. Coba Chrome, Edge, atau Firefox terbaru.",
    );
  return blob;
}
