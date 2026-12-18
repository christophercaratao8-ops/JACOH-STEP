// Auto-generated map of card-only 800x800 thumbnails in public/thumbs/
export const CARD_THUMBS = new Set<string>([
  "/img-1461-black-1.avif",
  "/img-2976-black-1.avif",
  "/img-2976-brown-1.avif",
  "/img-574-black-1.png",
  "/img-574-gray-1.png",
  "/img-574-white-1.png",
  "/img-arizona-beige-1.png",
  "/img-arizona-black-1.png",
  "/img-arizona-navy-1.png",
  "/img-chuckkids-black-1 .png",
  "/img-chucklift-black-1 .png",
  "/img-dlites-black-1.jfif",
  "/img-dlites-pink-1.jfif",
  "/img-dlites-white-1.jfif",
  "/img-kayano-black-1 .png",
  "/img-kayano-gray-1.png",
  "/img-kayano-white-1.png",
  "/img-novablast-black-1.jfif",
  "/img-novablast-white-1.webp",
  "/img-oldskool-black-1 .png",
  "/img-oldskool-white-1.png",
  "/img-pegasus-navy-1.png",
  "/img-pegasus-white-1.png",
  "/img-samba-pink-1.png",
  "/img-samba-white-1 .png",
  "/img-sk8hikids-black-1 .png",
  "/img-skechers-male-beige-1.jfif",
  "/img-skechers-male-black-1.jfif",
  "/img-starrunner-blue-1.png",
  "/img-starrunner-pink-1.png",
  "/img-suede-black-1 .png",
  "/img-suede-brown-1 .png",
  "/img-superstar-black-1.png",
  "/img-superstar-white-1 .png",
  "/img-ultraboost-black-1.png",
  "/img-ultraboost-gray-1.png"
]);

export function cardThumb(src: string | undefined): string {
  if (!src) return "";
  return CARD_THUMBS.has(src) ? "/thumbs" + src : src;
}
