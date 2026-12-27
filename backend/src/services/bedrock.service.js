const {
  BedrockRuntimeClient,
  ConverseCommand,
} = require("@aws-sdk/client-bedrock-runtime");

const client = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
  maxAttempts: 3,
});

async function generateAIResponse(prompt, options = {}) {
  const command = new ConverseCommand({
    modelId: process.env.BEDROCK_MODEL_ID || "us.amazon.nova-2-lite-v1:0",

    messages: [
      {
        role: "user",
        content: [{ text: prompt }],
      },
    ],

    inferenceConfig: {
      maxTokens: options.maxTokens ?? 512,
      temperature: options.temperature ?? 0.2,
    },
  });

  const response = await client.send(command, {
    abortSignal: AbortSignal.timeout(30000),
  });
  const text = response.output?.message?.content
    ?.map((item) => item.text || "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Bedrock returned an empty response");
  }

  return text;
}

module.exports = {
  generateAIResponse,
};
