// Keep this file in the project root: on Windows, `next dev --turbo` cannot
// resolve a loaderFile that sits inside a folder.
// Resizes images on Cloudinary instead of Vercel's image optimizer, whose plan
// quota returns 402 for every new size once it is used up.
export default function imageLoader({ src, width, quality }) {
  if (src.startsWith("https://res.cloudinary.com/") && src.includes("/image/upload/")) {
    const q = quality ? `q_${quality}` : "q_auto";
    return src.replace("/image/upload/", `/image/upload/f_auto,${q},c_limit,w_${width}/`);
  }

  if (src.startsWith("https://images.unsplash.com/")) {
    const url = new URL(src);
    url.searchParams.set("w", width);
    url.searchParams.set("q", quality || 75);
    return url.toString();
  }

  // Files in /public are served as they are. Next warns unless the URL changes
  // with the width, so it goes in a query string the file server ignores.
  return src.startsWith("/") ? `${src}?w=${width}` : src;
}
