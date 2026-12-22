import type { FileUIPart, UIMessage } from "ai";

export const MAX_IMAGES = 3;
/** Three images of this size, as base64, stay well inside the 1 MB that /api/chat accepts. */
const MAX_IMAGE_BYTES = 190_000;
const MAX_REQUEST_CHARS = 900_000;
/** Longest side in pixels and JPEG quality, tried in turn until the image is small enough. */
const SIZES = [
  [1600, 0.8],
  [1600, 0.62],
  [1280, 0.65],
  [1024, 0.6],
  [800, 0.55],
] as const;

/** Shrinks a picture in the browser. This also drops its hidden details, such as location. */
export async function prepareImage(file: File): Promise<FileUIPart> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    for (const [side, quality] of SIZES) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = "#fff"; // JPEG has no transparency.
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= (MAX_IMAGE_BYTES * 4) / 3)
        return { type: "file", mediaType: "image/jpeg", filename: file.name || "Image", url };
    }
  } catch {
    throw new Error("This image could not be opened. Try a JPG or PNG.");
  } finally {
    URL.revokeObjectURL(source);
  }
  throw new Error("This image is too large to send.");
}

/** Every request carries the conversation, so the oldest images are left out once it is full. */
export function fitImages(messages: UIMessage[], limit = MAX_REQUEST_CHARS): UIMessage[] {
  let left = limit;
  return [...messages]
    .reverse()
    .map((message) => {
      const size = JSON.stringify(message).length;
      if (size <= left || !message.parts.some((part) => part.type === "file")) {
        left -= size;
        return message;
      }
      const parts = message.parts.map((part) =>
        part.type === "file"
          ? { type: "text" as const, text: "[An image sent earlier, no longer attached]" }
          : part,
      );
      const smaller = { ...message, parts };
      left -= JSON.stringify(smaller).length;
      return smaller;
    })
    .reverse();
}
