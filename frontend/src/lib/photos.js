import { supabase } from "./supabase";

const BUCKET = "menu-photos";

/** Shrink a photo to at most 1200px on its long edge as JPEG (quality 0.8).
 *  Food photos from a phone camera are several MB; the Supabase free tier
 *  gives 1 GB of storage, so every upload is compressed first. */
export function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxEdge = 1200;
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Could not process that photo."));
          } else {
            resolve(new File([blob], "photo.jpg", { type: "image/jpeg" }));
          }
        },
        "image/jpeg",
        0.8,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that photo."));
    };
    img.src = url;
  });
}

/** Upload a (compressed) photo to the menu-photos bucket and return its
 *  public URL. Files are stored under the owner's user id. */
export async function uploadPhoto(file, ownerId) {
  if (!supabase) throw new Error("Supabase is not configured yet.");
  const compressed = await compressImage(file);
  const path = `${ownerId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, compressed, { cacheControl: "3600", upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
