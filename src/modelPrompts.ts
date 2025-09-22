type Gen = (task: string) => string;

export const prompts: Record<string, Gen> = {
  openai: (task) => `You are a precise, fast assistant.\nTask: ${task}\nReturn only the final result.`,
  gemini: (task) => `You are Gemini. Goal: ${task}\nReturn concise, correct output only.`,
  banana: (task) => `${task}, ultra-detailed, cinematic lighting, photorealistic, sharp focus\nNegative: low-res, blurry, watermark`,
  imagegen: (task) => `${task}, photorealistic, global illumination, coherent anatomy --ar 3:4\nNegative: blurry, lowres, deformed, text, watermark`,
  universal: (task) => `ROLE: Expert\nGOAL: ${task}\nDELIVER: final answer only`
};

export function buildAll(task: string): Array<[string, string]> {
  return [
    ["OpenAI", prompts.openai(task)],
    ["Gemini", prompts.gemini(task)],
    ["Banana/Nano Banana", prompts.banana(task)],
    ["Image Gen (Midjourney/FLUX/SD)", prompts.imagegen(task)],
    ["Universal LLM", prompts.universal(task)]
  ];
}
