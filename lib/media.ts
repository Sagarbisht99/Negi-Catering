export type MediaKind = "image" | "video";

export type GalleryMedia = {
  id: string;
  /** Image or video URL */
  image: string;
  /** Poster image for videos */
  thumbnail?: string;
  type?: MediaKind;
  caption?: string;
};

/**
 * ImageKit can render a poster frame for any video by appending
 * `/ik-thumbnail.jpg` to the file URL.
 */
export function videoPosterUrl(videoUrl: string): string | undefined {
  if (!videoUrl || !/^https?:\/\//i.test(videoUrl)) return undefined;
  if (/\/ik-thumbnail\.jpe?g(\?|$)/i.test(videoUrl)) return videoUrl;
  return `${videoUrl.replace(/\?.*$/, "")}/ik-thumbnail.jpg`;
}

export function isVideo(media: { type?: MediaKind; image: string }): boolean {
  if (media.type === "video") return true;
  if (media.type === "image") return false;
  return /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(media.image);
}

/** Poster/thumbnail URL used in grids — never the raw video file. */
export function mediaThumbnail(media: GalleryMedia): string | undefined {
  if (!isVideo(media)) return media.image;
  return media.thumbnail || videoPosterUrl(media.image);
}

/**
 * Ask ImageKit for a small variant of an image. Used where Next's optimizer is
 * bypassed (admin tables), so a 4K poster is not downloaded for a 48px tile.
 */
export function imagekitThumb(url: string | undefined, width: number): string | undefined {
  if (!url) return undefined;
  if (!/^https:\/\/ik\.imagekit\.io\//i.test(url)) return url;
  const [base] = url.split("?");
  return `${base}?tr=w-${width}`;
}
