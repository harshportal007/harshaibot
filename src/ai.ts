// src/ai.ts
import { HfInference } from "@huggingface/inference";

export const AI_DISABLED = process.env.AI_PROMPTS_DISABLED === "true";

const HF_TOKEN = process.env.HF_TOKEN!;
if (!HF_TOKEN) throw new Error("Missing HF_TOKEN");

const ORDER = (process.env.HF_MODEL_ORDER || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);
const FALLBACK = process.env.HF_MODEL_FALLBACK || "Qwen/Qwen2.5-7B-Instruct";
const MODELS = ORDER.length ? ORDER : [FALLBACK];

const hf = new HfInference(HF_TOKEN);

// One-shot instruction for text-generation endpoints
const SYSTEM = `You generate FINAL, ready-to-paste prompts for different AI tools.
Return ONLY valid JSON with these keys:
{
  "openai": "<final prompt>",
  "gemini": "<final prompt>",
  "banana": "<final image prompt for Banana/Nano Banana>",
  "image": "<final prompt for Midjourney/FLUX/StableDiffusion>",
  "video": "<final prompt for text-to-video models>",
  "universal": "<single generic LLM prompt>"
}
Rules:
- No chain-of-thought or meta; only final prompts.
- "openai" & "gemini": task-complete; if code is relevant, ask for runnable code.
- "banana" & "image": include style, camera, lighting, composition; add a short negative list.
- "video": short cinematic description with camera motion & pacing; 40–90 words.
- Each prompt 60–180 words max (video 40–90).
Wrap ONLY the JSON inside <json>...</json> tags. No other text.`;

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try { return JSON.stringify(err); } catch { return String(err); }
}

function extractJSONBetweenTags(s: string) {
  const m = s.match(/<json>([\s\S]*?)<\/json>/i);
  const body = m ? m[1] : s;
  const cleaned = body.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

async function callOne(model: string, task: string) {
  const prompt = `${SYSTEM}\n\nUser goal:\n${task}\n\nRespond with:\n<json>{...}</json>`;
  const out = await hf.textGeneration({
    model,
    inputs: prompt,
    parameters: {
      max_new_tokens: 900,
      temperature: 0.6,
      return_full_text: false,
      stop: ["</json>"]
    }
  });

  const text = (out as any)?.generated_text || "";
  const data = extractJSONBetweenTags(text);
  const keys = ["openai", "gemini", "banana", "image", "video", "universal"] as const;
  for (const k of keys) if (!data?.[k] || typeof data[k] !== "string") data[k] = "";
  return data as Record<(typeof keys)[number], string>;
}

/** Try models in order until one returns valid JSON */
export async function aiGeneratePrompts(task: string) {
  if (AI_DISABLED) throw new Error("AI prompts disabled via AI_PROMPTS_DISABLED=true");

  let lastErr: unknown;
  for (const m of MODELS) {
    try {
      return await callOne(m, task);
    } catch (err) {
      lastErr = err;
      console.error(`[ai] model failed: ${m}`, getErrorMessage(err));
    }
  }
  if (!MODELS.includes(FALLBACK)) {
    try {
      return await callOne(FALLBACK, task);
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`All models failed: ${getErrorMessage(lastErr)}`);
}
