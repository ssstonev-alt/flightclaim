export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type ModelRequest = {
  name: string;
  instructions: string;
  input: string;
  properties: Record<string, object>;
};

export type GenerateStructured = (request: ModelRequest) => Promise<unknown>;

export function gatewayGenerator(
  { apiKey, model }: { apiKey: string; model: string },
  fetchRequest: typeof fetch = fetch,
): GenerateStructured {
  return async ({ name, instructions, input, properties }) => {
    const response = await fetchRequest("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        model,
        stream: false,
        max_tokens: 600,
        messages: [{ role: "system", content: instructions }, { role: "user", content: input }],
        response_format: {
          type: "json_schema",
          json_schema: {
            name,
            strict: true,
            schema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
          },
        },
        providerOptions: { gateway: { zeroDataRetention: true, disallowPromptTraining: true } },
      }),
    });

    if (!response.ok) throw new Error("The model service is unavailable.");
    const result: unknown = await response.json();
    const choice: unknown = isRecord(result) && Array.isArray(result.choices) ? result.choices[0] : undefined;
    const message = isRecord(choice) && choice.finish_reason === "stop" ? choice.message : undefined;
    if (!isRecord(message) || typeof message.content !== "string" || message.refusal) {
      throw new Error("The model did not return a complete result.");
    }
    try {
      return JSON.parse(message.content) as unknown;
    } catch {
      throw new Error("The model did not return valid JSON.");
    }
  };
}

export function configuredGenerator(): GenerateStructured | undefined {
  if (process.env.FLIGHTCLAIM_ENABLE_AI !== "true") return;
  const apiKey = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
  if (!apiKey) return;
  const model = process.env.AI_GATEWAY_MODEL || "openai/gpt-5.4-mini";
  return gatewayGenerator({ apiKey, model });
}
