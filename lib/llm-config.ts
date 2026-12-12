// Pin the endpoint and router so legacy provider settings cannot enable paid inference.
export function llmConfig() {
  return {
    base: "https://openrouter.ai/api/v1",
    key: process.env.OPENROUTER_API_KEY?.trim(),
    model: "openrouter/free",
  };
}