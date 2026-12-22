const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
]);

const VOICE_MIME_TYPES = new Set([
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/aac",
  "audio/flac",
  "audio/webm",
  "video/webm",
  "video/mp4"
]);

async function validateGroupMessageUploads(files) {
  const { fileTypeFromBuffer } = await import("file-type");
  const uploadedFiles = [
    ...(Array.isArray(files?.image) ? files.image.map(file => ({ file, field: "image" })) : []),
    ...(Array.isArray(files?.voice) ? files.voice.map(file => ({ file, field: "voice" })) : [])
  ];

  for (const { file, field } of uploadedFiles) {
    if (!Buffer.isBuffer(file?.buffer) || file.buffer.length === 0) {
      return { valid: false, message: "Uploaded file is empty or invalid." };
    }

    const detected = await fileTypeFromBuffer(file.buffer);
    const allowed = field === "image" ? IMAGE_MIME_TYPES : VOICE_MIME_TYPES;
    const compatibleVoiceContainer = field === "voice" && (
      (file.mimetype === "audio/webm" && detected?.mime === "video/webm") ||
      (file.mimetype === "audio/mp4" && detected?.mime === "video/mp4")
    );
    if (!detected || !allowed.has(detected.mime) || (detected.mime !== file.mimetype && !compatibleVoiceContainer)) {
      return {
        valid: false,
        message: field === "image"
          ? "Invalid image file. Upload a genuine JPG, PNG, WEBP or GIF image."
          : "Invalid voice file. Upload a supported genuine audio recording."
      };
    }
  }

  return { valid: true };
}

module.exports = { validateGroupMessageUploads };
