"use server";

import { revalidatePath } from "next/cache";
import { deleteImage, uploadGalleryMedia } from "@/lib/imagekit";
import { videoPosterUrl, type MediaKind } from "@/lib/media";
import { GalleryImage } from "@/lib/models/GalleryImage";
import { dbConnect } from "@/lib/mongodb";
import { serializeDoc } from "@/lib/serialize";
import { requireAdmin } from "@/lib/session";
import { galleryFieldsSchema, parseWithZod } from "@/lib/validation";

export type GalleryImageRecord = {
  id: string;
  image: string;
  fileId?: string;
  /** Poster frame URL (videos only) */
  thumbnail?: string;
  type?: MediaKind;
  caption: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
};

function refreshGallery() {
  revalidatePath("/");
  revalidatePath("/gallery");
  revalidatePath("/admin/gallery");
  revalidatePath("/admin/dashboard");
  revalidatePath("/sitemap");
  revalidatePath("/sitemap.xml");
}

function readFields(formData: FormData) {
  return parseWithZod(galleryFieldsSchema, {
    type: formData.get("type") === "video" ? "video" : "image",
    caption: String(formData.get("caption") ?? ""),
    isActive: formData.get("isActive") === "on",
  });
}

function normalizeGalleryImage(row: GalleryImageRecord): GalleryImageRecord {
  const type: MediaKind = row.type === "video" ? "video" : "image";
  return {
    ...row,
    caption: row.caption ?? "",
    type,
    thumbnail:
      type === "video"
        ? row.thumbnail || videoPosterUrl(row.image)
        : undefined,
    isActive: row.isActive !== false,
    sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 100,
  };
}

const gallerySort = { sortOrder: 1 as const, createdAt: -1 as const };

/** Place new uploads above the current top item. */
async function nextTopSortOrder() {
  const top = await GalleryImage.findOne({ sortOrder: { $type: "number" } })
    .sort({ sortOrder: 1 })
    .select("sortOrder")
    .lean();
  return typeof top?.sortOrder === "number" ? top.sortOrder - 1 : 0;
}

/** Active images for the public gallery page (safe fallback to []). */
export async function listPublishedGallery(
  limit?: number,
): Promise<GalleryImageRecord[]> {
  try {
    if (!process.env.MONGODB_URI) return [];
    await dbConnect();
    let query = GalleryImage.find({ isActive: { $ne: false } }).sort(gallerySort);
    if (limit && limit > 0) query = query.limit(limit);
    const rows = await query.lean();
    return rows.map((row) =>
      normalizeGalleryImage(serializeDoc<GalleryImageRecord>(row)),
    );
  } catch {
    return [];
  }
}

export async function listGallery(): Promise<GalleryImageRecord[]> {
  await requireAdmin();
  await dbConnect();
  const rows = await GalleryImage.find().sort(gallerySort).lean();
  return rows.map((row) =>
    normalizeGalleryImage(serializeDoc<GalleryImageRecord>(row)),
  );
}

/** Add gallery media — an image or video file is required. */
export async function createGalleryImage(formData: FormData) {
  await requireAdmin();
  const fields = readFields(formData);

  const mediaFile = formData.get("image") as File | null;
  const media = await uploadGalleryMedia(mediaFile);
  if (!media.url || !media.type) throw new Error("Image or video is required");

  await dbConnect();
  const nextOrder = await nextTopSortOrder();

  await GalleryImage.create({
    caption: fields.caption,
    isActive: fields.isActive,
    type: media.type,
    thumbnail: media.thumbnail,
    image: media.url,
    fileId: media.fileId,
    sortOrder: nextOrder,
  });
  refreshGallery();
}

export async function updateGalleryImage(id: string, formData: FormData) {
  await requireAdmin();
  const fields = readFields(formData);

  await dbConnect();
  const existing = await GalleryImage.findById(id);
  if (!existing) throw new Error("Gallery image not found");

  const mediaFile = formData.get("image") as File | null;
  const media = await uploadGalleryMedia(mediaFile, existing.image);

  if (media.fileId && existing.fileId && media.fileId !== existing.fileId) {
    await deleteImage(existing.fileId as string);
  }

  const nextType: MediaKind = media.type ?? fields.type;
  const nextThumbnail =
    nextType === "video"
      ? media.thumbnail ||
        (existing.type === "video" ? existing.thumbnail : undefined) ||
        videoPosterUrl(media.url)
      : undefined;

  existing.set({
    caption: fields.caption,
    isActive: fields.isActive,
    type: nextType,
    thumbnail: nextThumbnail,
    image: media.url,
    fileId: media.fileId ?? existing.fileId,
  });
  await existing.save();
  refreshGallery();
}

export async function toggleGalleryActive(id: string, isActive: boolean) {
  await requireAdmin();
  await dbConnect();
  await GalleryImage.findByIdAndUpdate(id, { isActive });
  refreshGallery();
}

/** Move a gallery image up/down — website order updates after revalidate. */
export async function moveGalleryImage(id: string, direction: "up" | "down") {
  await requireAdmin();
  await dbConnect();

  const rows = await GalleryImage.find().sort(gallerySort).lean();
  const index = rows.findIndex((row) => String(row._id) === id);
  if (index < 0) throw new Error("Gallery image not found");

  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= rows.length) return;

  const ordered = [...rows];
  [ordered[index], ordered[swapWith]] = [ordered[swapWith], ordered[index]];

  await Promise.all(
    ordered.map((row, i) =>
      GalleryImage.findByIdAndUpdate(row._id, { sortOrder: i }),
    ),
  );

  refreshGallery();
}

export async function deleteGalleryImage(id: string) {
  await requireAdmin();
  await dbConnect();

  const existing = await GalleryImage.findById(id);
  if (!existing) throw new Error("Gallery image not found");

  await deleteImage(existing.fileId as string | undefined);
  await GalleryImage.findByIdAndDelete(id);
  refreshGallery();
}
