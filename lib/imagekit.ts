import ImageKit, { toFile } from "@imagekit/nodejs";

const DEFAULT_MAX_BYTES = 5_000_000;
const DEFAULT_MAX_VIDEO_BYTES = 25_000_000;

const FOLDERS = {
  services: "/negi-catering/services",
  blogs: "/negi-catering/blogs",
  offers: "/negi-catering/offers",
  careers: "/negi-catering/careers",
  gallery: "/negi-catering/gallery",
} as const;

export type ImageKitFolder = keyof typeof FOLDERS;

let client: ImageKit | null = null;

export function isImageKitConfigured() {
  return Boolean(
    process.env.IMAGEKIT_PRIVATE_KEY &&
      process.env.IMAGEKIT_PUBLIC_KEY &&
      process.env.IMAGEKIT_URL_ENDPOINT,
  );
}

function getImageKit() {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error("ImageKit credentials are not configured in env.");
  }

  if (!client) {
    client = new ImageKit({ privateKey });
  }

  return client;
}

function isImageFile(file: File) {
  if (file.type.startsWith("image/")) return true;
  // OS drag-drop often sends empty MIME — accept by extension
  return /\.(jpe?g|png|gif|webp|bmp|svg|avif|heic|heif)$/i.test(file.name);
}

function isVideoFile(file: File) {
  if (file.type.startsWith("video/")) return true;
  return /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
}

function fileExtension(file: File, fallback = "jpg") {
  const fromName = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  const fromMime = file.type.split("/")[1]?.split(";")[0]?.toLowerCase();
  return (fromName || fromMime || fallback).replace("jpeg", "jpg");
}

function validateImageFile(file: File, maxBytes: number) {
  if (file.size > maxBytes) {
    throw new Error(`Image must be ${Math.round(maxBytes / 1_000_000)}MB or smaller`);
  }
  if (!isImageFile(file)) {
    throw new Error("Please upload an image file");
  }
}

export async function uploadImage(
  file: File | null,
  folder: ImageKitFolder,
  prefix: string,
  fallback = "",
  maxBytes = DEFAULT_MAX_BYTES,
) {
  console.log("[uploadImage]", file ? { name: file.name, size: file.size, type: file.type || "(empty)" } : null);

  if (!file || file.size === 0) {
    return { url: fallback, fileId: undefined as string | undefined };
  }

  validateImageFile(file, maxBytes);

  if (!isImageKitConfigured()) {
    throw new Error("ImageKit credentials are not configured in env.");
  }

  const fromMime = file.type.split("/")[1]?.replace("jpeg", "jpg");
  const fromName = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  const extension = (fromMime || fromName || "jpg").replace("jpeg", "jpg");
  const fileName = `${prefix}-${Date.now()}.${extension}`;
  const mime = file.type || `image/${extension === "jpg" ? "jpeg" : extension}`;

  try {
    const uploadFile = await toFile(await file.arrayBuffer(), fileName, { type: mime });
    const response = await getImageKit().files.upload({
      file: uploadFile,
      fileName,
      folder: FOLDERS[folder],
    });

    if (!response.url) {
      throw new Error("ImageKit upload failed");
    }

    console.log("[uploadImage] ok", response.url);
    return { url: response.url, fileId: response.fileId };
  } catch (err) {
    console.error("[ImageKit]", err);
    const message = err instanceof Error ? err.message : "ImageKit upload failed";
    if (message.toLowerCase().includes("connection")) {
      throw new Error("Could not reach ImageKit. Check internet and try again.");
    }
    throw new Error(message);
  }
}

export type GalleryMediaUpload = {
  url: string;
  fileId?: string;
  type?: "image" | "video";
  /** Poster frame URL (videos only) */
  thumbnail?: string;
};

/**
 * Gallery upload — accepts images and videos. Videos get an ImageKit-generated
 * poster frame so grids never have to download the video itself.
 */
export async function uploadGalleryMedia(
  file: File | null,
  fallback = "",
  maxImageBytes = DEFAULT_MAX_BYTES,
  maxVideoBytes = DEFAULT_MAX_VIDEO_BYTES,
): Promise<GalleryMediaUpload> {
  if (!file || file.size === 0) {
    return { url: fallback };
  }

  const video = isVideoFile(file);
  const maxBytes = video ? maxVideoBytes : maxImageBytes;

  if (file.size > maxBytes) {
    throw new Error(
      `${video ? "Video" : "Image"} must be ${Math.round(maxBytes / 1_000_000)}MB or smaller`,
    );
  }
  if (!video && !isImageFile(file)) {
    throw new Error("Please upload an image or video file");
  }
  if (!isImageKitConfigured()) {
    throw new Error("ImageKit credentials are not configured in env.");
  }

  const extension = fileExtension(file, video ? "mp4" : "jpg");
  const fileName = `gallery-${Date.now()}.${extension}`;
  const mime =
    file.type ||
    (video
      ? `video/${extension === "mov" ? "quicktime" : extension}`
      : `image/${extension === "jpg" ? "jpeg" : extension}`);

  try {
    const uploadFile = await toFile(await file.arrayBuffer(), fileName, {
      type: mime,
    });
    const response = await getImageKit().files.upload({
      file: uploadFile,
      fileName,
      folder: FOLDERS.gallery,
    });

    if (!response.url) {
      throw new Error("ImageKit upload failed");
    }

    return {
      url: response.url,
      fileId: response.fileId,
      type: video ? "video" : "image",
      thumbnail: video
        ? response.thumbnailUrl || `${response.url}/ik-thumbnail.jpg`
        : undefined,
    };
  } catch (err) {
    console.error("[ImageKit]", err);
    const message = err instanceof Error ? err.message : "ImageKit upload failed";
    if (message.toLowerCase().includes("connection")) {
      throw new Error("Could not reach ImageKit. Check internet and try again.");
    }
    throw new Error(message);
  }
}

export async function deleteImage(fileId?: string | null) {
  if (!fileId || !isImageKitConfigured()) return;

  try {
    await getImageKit().files.delete(fileId);
  } catch {
    // Ignore ImageKit delete failures so DB cleanup still proceeds.
  }
}

const RESUME_MAX_BYTES = 5_000_000;
const RESUME_EXTENSIONS = ["pdf", "doc", "docx"] as const;

/** Resume / CV upload for job applications — PDF or Word only. */
export async function uploadResume(
  file: File | null,
  maxBytes = RESUME_MAX_BYTES,
) {
  console.log(
    "[uploadResume]",
    file ? { name: file.name, size: file.size, type: file.type || "(empty)" } : null,
  );

  if (!file || file.size === 0) {
    throw new Error("Please attach your resume (PDF, DOC, or DOCX)");
  }

  if (file.size > maxBytes) {
    throw new Error(
      `Resume must be ${Math.round(maxBytes / 1_000_000)}MB or smaller`,
    );
  }

  const extension =
    RESUME_EXTENSIONS.find(
      (ext) => file.name.toLowerCase().endsWith(`.${ext}`),
    ) ?? "";

  if (!extension) {
    throw new Error("Resume must be a PDF, DOC, or DOCX file");
  }

  if (!isImageKitConfigured()) {
    throw new Error("ImageKit credentials are not configured in env.");
  }

  const fileName = `resume-${Date.now()}.${extension}`;
  const mime =
    file.type ||
    (extension === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

  try {
    const uploadFile = await toFile(await file.arrayBuffer(), fileName, {
      type: mime,
    });
    const response = await getImageKit().files.upload({
      file: uploadFile,
      fileName,
      folder: FOLDERS.careers,
    });

    if (!response.url) {
      throw new Error("Resume upload failed");
    }

    console.log("[uploadResume] ok", response.url);
    return {
      url: response.url,
      fileId: response.fileId,
      name: file.name,
      size: file.size,
    };
  } catch (err) {
    console.error("[ImageKit]", err);
    const message = err instanceof Error ? err.message : "Resume upload failed";
    if (message.toLowerCase().includes("connection")) {
      throw new Error("Could not reach the file server. Check internet and try again.");
    }
    throw new Error(message);
  }
}

export const deleteResumeFile = deleteImage;

// Backwards-compatible helpers for offers
export const uploadOfferImage = (file: File | null, fallback = "") =>
  uploadImage(file, "offers", "offer", fallback);

export const deleteOfferImage = deleteImage;

export const deleteGalleryImage = deleteImage;
