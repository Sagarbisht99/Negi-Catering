import type { GalleryImageRecord } from "@/app/actions/gallery";
import { isVideo, mediaThumbnail } from "@/lib/media";
import Image from "next/image";
import Link from "next/link";

export default function HomeGalleryPreview({
  images,
}: {
  images: GalleryImageRecord[];
}) {
  if (!images.length) return null;

  return (
    <section
      className="mx-auto max-w-7xl px-3 py-10 sm:px-4 md:px-6 md:py-16"
      aria-labelledby="home-gallery-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-terracotta">
            A few moments
          </p>
          <h2
            id="home-gallery-heading"
            className="mt-2 font-display text-2xl font-semibold text-ink sm:text-3xl md:text-4xl"
          >
            From our gallery
          </h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Food, celebrations, and the details that make every gathering special.
          </p>
        </div>
        <Link
          href="/gallery"
          className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-terracotta transition hover:text-terracotta-dark"
        >
          View more
          <span aria-hidden="true">&rarr;</span>
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {images.map((item, index) => {
          const video = isVideo(item);
          const poster = mediaThumbnail(item);

          return (
            <Link
              key={item.id}
              href="/gallery"
              aria-label={
                item.caption ||
                `View gallery ${video ? "video" : "photo"} ${index + 1}`
              }
              className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-ivory-deep ring-1 ring-line"
            >
              {poster ? (
                <Image
                  src={poster}
                  alt={
                    item.caption ||
                    `Negi Caterers gallery ${video ? "video" : "photo"} ${index + 1}`
                  }
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 300px"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  quality={75}
                />
              ) : null}
              {video ? (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/30">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-ink shadow-lg">
                    <PlayIcon />
                  </span>
                </span>
              ) : null}
              {item.caption ? (
                <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-ink/75 to-transparent px-3 pb-3 pt-8 text-xs font-semibold text-white">
                  {item.caption}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M9 7.2v9.6L17 12 9 7.2Z" fill="currentColor" />
    </svg>
  );
}
