"use client";

import { useState } from "react";
import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { faNumber } from "@/lib/format";

export function PropertyGallery({ images = [], title = "", priority = false, className }) {
  const safeImages = images.length ? images : ["/images/property-2.jpg"];
  const [prevTitle, setPrevTitle] = useState(title);
  const [activeIndex, setActiveIndex] = useState(0);

  if (prevTitle !== title) {
    setPrevTitle(title);
    setActiveIndex(0);
  }

  const activeImage = safeImages[activeIndex] || safeImages[0];

  return (
    <div className={cn("space-y-3", className)}>
      <div className="relative aspect-[16/10] overflow-hidden rounded-card border border-line bg-ivory-100 shadow-card">
        <Image
          src={activeImage}
          alt={`${title} — تصویر ${faNumber(activeIndex + 1)}`}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 780px, 100vw"
          className="object-cover"
        />
        {safeImages.length > 1 ? (
          <span className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-full bg-navy-950/70 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            <ImageIcon className="size-3.5" aria-hidden="true" />
            {faNumber(activeIndex + 1)} / {faNumber(safeImages.length)}
          </span>
        ) : null}
      </div>

      {safeImages.length > 1 ? (
        <div
          className="mf-scrollbar flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="تصاویر ملک"
        >
          {safeImages.map((image, index) => (
            <button
              key={`${image}-${index}`}
              type="button"
              role="tab"
              aria-selected={index === activeIndex}
              aria-label={`نمایش تصویر ${faNumber(index + 1)}`}
              onClick={() => setActiveIndex(index)}
              className={cn(
                "relative aspect-[4/3] w-[88px] shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-[border-color,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 sm:w-28",
                index === activeIndex
                  ? "border-navy-800"
                  : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              <Image src={image} alt="" fill sizes="112px" className="object-cover" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
