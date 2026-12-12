"use client";

import { useRef } from "react";
import Image from "next/image";
import { ImagePlus, Star, X } from "lucide-react";
import { IMAGE_ACCEPT, useImageUpload } from "@/components/admin/useImageUpload";

/**
 * `value` is either a single URL string (multiple=false) or an array of URL
 * strings (multiple=true). `onChange` receives the same shape back.
 *
 * When `multiple` and `showCoverPicker` are both set, the first image in the
 * array is treated as the "cover" — each other thumbnail gets a star button
 * that promotes it to index 0.
 */
export default function ImageUploader({
  value,
  onChange,
  multiple = false,
  folder = "sakpack",
  previewClassName = "h-24 w-24",
  showCoverPicker = false,
}) {
  const urls = multiple ? value || [] : value ? [value] : [];

  // Uploads finish one at a time, after several renders, so appending has to
  // read the latest array from a ref and not from the render that started it.
  const valueRef = useRef(value);
  valueRef.current = value;

  const inputRef = useRef(null);
  const { upload, overlay, error, note } = useImageUpload();

  const addUrl = (url) => {
    if (multiple) {
      const next = [...(valueRef.current || []), url];
      valueRef.current = next;
      onChange(next);
    } else {
      onChange(url);
    }
  };

  const pick = (files) => upload(multiple ? files : Array.from(files).slice(0, 1), folder, addUrl);

  const removeAt = (idx) => {
    if (multiple) onChange((value || []).filter((_, i) => i !== idx));
    else onChange(null);
  };

  const setCover = (idx) => {
    if (idx === 0) return;
    const rest = urls.filter((_, i) => i !== idx);
    onChange([urls[idx], ...rest]);
  };

  const showCover = multiple && showCoverPicker && urls.length > 1;

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {urls.map((url, idx) => (
          <div key={url} className={`relative overflow-hidden rounded-xl border ${idx === 0 && showCover ? "border-gold-400/60" : "border-ink/15"} ${previewClassName}`}>
            <Image src={url} alt="" fill sizes="(max-width: 640px) 100vw, 448px" className="object-cover" />
            <button
              type="button"
              onClick={() => removeAt(idx)}
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <X className="h-3 w-3" />
            </button>
            {showCover && (
              <button
                type="button"
                onClick={() => setCover(idx)}
                disabled={idx === 0}
                title={idx === 0 ? "Cover image" : "Set as cover image"}
                className={`absolute bottom-1 left-1 flex items-center gap-1 rounded-full px-1.5 py-0.5 text-base font-semibold uppercase tracking-wide backdrop-blur-sm ${
                  idx === 0 ? "bg-gold-gradient text-ink" : "bg-black/60 text-ivory/80 hover:text-gold-300"
                }`}
              >
                <Star className={`h-2.5 w-2.5 ${idx === 0 ? "fill-ink" : ""}`} />
                {idx === 0 ? "Cover" : "Set"}
              </button>
            )}
          </div>
        ))}

        {(multiple || urls.length === 0) && (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pick(e.dataTransfer.files);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink/15 text-ink/40 transition-colors hover:border-gold-400/50 hover:text-gold-600 ${previewClassName}`}
            >
              <ImagePlus className="h-5 w-5" />
              <span className="text-base">Upload</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              multiple={multiple}
              className="hidden"
              onChange={(e) => {
                pick(Array.from(e.target.files));
                e.target.value = ""; // lets the same file be picked again
              }}
            />
          </>
        )}
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-500">{error}</p>}
      {note && <p className="mt-2 text-sm text-ink/40">{note}</p>}
      {overlay}
    </div>
  );
}
