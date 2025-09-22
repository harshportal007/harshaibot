export function promptizeImage(user: string, styleHints?: string) {
  const base = user.trim();
  const style = styleHints ? `\nSTYLE HINTS: ${styleHints}` : "";
  // Expand minimal user text into a rich, model-friendly prompt
  return [
    base,
    "high detail, sharp focus, coherent anatomy, realistic textures, global illumination, volumetric light, subtle film grain",
    "camera: 35mm lens, f/2.0, shallow depth of field, balanced exposure",
    "composition: rule of thirds, leading lines, clean background, clear subject separation",
    "negative: lowres, blurry, overexposed, underexposed, watermark, text, artifacts, extra fingers, deformed anatomy",
    style
  ].filter(Boolean).join("\n");
}

export function promptizeVideo(user: string, styleHints?: string) {
  const base = user.trim();
  const style = styleHints ? `\nSTYLE HINTS: ${styleHints}` : "";
  // Short cinematic description + motion
  return [
    base,
    "cinematic camera, gentle motion, smooth pacing, natural parallax, consistent lighting across frames",
    "shot plan: establishing → medium → detail, coherent scene evolution, no jump cuts",
    "negative: jitter, flicker, heavy compression, warped faces, morphing objects, text overlay, watermark",
    style
  ].filter(Boolean).join("\n");
}
