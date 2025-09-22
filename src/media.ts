let IMAGE_MODEL = process.env.HF_IMAGE_MODEL || "black-forest-labs/FLUX.1-schnell";
let VIDEO_MODEL = process.env.HF_VIDEO_MODEL || "ali-vilab/text-to-video-ms-1.7b";

const HF_TOKEN = process.env.HF_TOKEN!;
if (!HF_TOKEN) throw new Error("Missing HF_TOKEN");

export function getImageModel() { return IMAGE_MODEL; }
export function getVideoModel() { return VIDEO_MODEL; }
export function setImageModel(m: string) { if (m) IMAGE_MODEL = m; }
export function setVideoModel(m: string) { if (m) VIDEO_MODEL = m; }

async function hfBinaryPOST(model: string, body: unknown, accept?: string): Promise<Buffer> {
  const url = `https://api-inference.huggingface.co/models/${encodeURIComponent(model)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${HF_TOKEN}`,
      "Content-Type": "application/json",
      ...(accept ? { Accept: accept } : {})
    },
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => "");
    throw new Error(`HF ${model} failed (${r.status}): ${txt || r.statusText}`);
  }
  const arr = await r.arrayBuffer();
  return Buffer.from(arr);
}

type ImgOpts = {
  width?: number; height?: number; seed?: number; steps?: number; guidance?: number;
  negative_prompt?: string;
};
type VidOpts = {
  width?: number; height?: number; seconds?: number; fps?: number; num_frames?: number; seed?: number;
};
const IMG_ACCEPT = process.env.HF_IMAGE_ACCEPT || "image/png"; // or "image/jpeg"

export async function generateImage(prompt: string, opts: ImgOpts = {}): Promise<Buffer> {
  return hfBinaryPOST(
    IMAGE_MODEL,
    {
      inputs: prompt,
      parameters: {
        width: opts.width,
        height: opts.height,
        num_inference_steps: opts.steps,
        guidance_scale: opts.guidance,
        negative_prompt: opts.negative_prompt,
        seed: opts.seed
      }
    },
    IMG_ACCEPT
  );
}


export async function generateVideoFromText(prompt: string, opts: VidOpts = {}): Promise<Buffer> {
  const seconds = opts.seconds ?? 4;
  const fps = opts.fps ?? 8;
  const num_frames = opts.num_frames ?? seconds * fps;

  return hfBinaryPOST(VIDEO_MODEL, {
    inputs: prompt,
    parameters: {
      width: opts.width, height: opts.height, num_frames, fps, seed: opts.seed
    }
  }, "*/*");
}
