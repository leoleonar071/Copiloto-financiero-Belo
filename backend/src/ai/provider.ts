import {
  addDecimalStrings,
  compareDecimalStrings,
  divDecimalStrings,
  mulDecimalStrings,
} from "../../../src/domain/decimalMoney";

export interface ToolDefinitionSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatToolCall {
  id: string;
  name: string;
  argumentsJson: string;
}

export type ProviderChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: Array<{
        id: string;
        type: "function";
        function: { name: string; arguments: string };
      }>;
    }
  | { role: "tool"; tool_call_id: string; name?: string; content: string };

export interface InferenceTurnResult {
  text: string;
  toolCalls: ChatToolCall[];
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: string;
}

export interface AgentInferenceProvider {
  completeTurn(params: {
    messages: ProviderChatMessage[];
    tools: ToolDefinitionSpec[];
    signal?: AbortSignal;
  }): Promise<InferenceTurnResult>;
}

interface ModelPricePerMillion {
  inputUsdPerMillion: string;
  outputUsdPerMillion: string;
}

const MODEL_PRICING: Record<string, ModelPricePerMillion> = {
  "@cf/deepseek-ai/deepseek-v4.1-flash-1017": {
    inputUsdPerMillion: "0.14",
    outputUsdPerMillion: "0.40",
  },
  "@cf/zai-org/glm-5.3": {
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "0.60",
  },
  "@cf/openai/gpt-oss-120b": {
    inputUsdPerMillion: "0.25",
    outputUsdPerMillion: "0.60",
  },
  "@cf/qwen/qwen3.8-27b": {
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "0.60",
  },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": {
    inputUsdPerMillion: "0.29",
    outputUsdPerMillion: "2.25",
  },
  "@cf/qwen/qwen3-30b-a3b-fp8": {
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "0.60",
  },
  "@cf/zai-org/glm-4.7-flash": {
    inputUsdPerMillion: "0.0605",
    outputUsdPerMillion: "0.40",
  },
  "@cf/google/gemma-4-26b-a4b-it": {
    inputUsdPerMillion: "0.10",
    outputUsdPerMillion: "0.30",
  },
  "@cf/openai/gpt-oss-20b": {
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "0.30",
  },
  "@cf/daily-co/phonellm-mini-alpha-2": {
    inputUsdPerMillion: "0.10",
    outputUsdPerMillion: "0.30",
  },
};

export function estimateTurnCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): string {
  const pricing = MODEL_PRICING[model] ?? {
    inputUsdPerMillion: "0.20",
    outputUsdPerMillion: "0.40",
  };
  const inMillions = divDecimalStrings(String(Math.max(0, promptTokens)), "1000000", 10);
  const outMillions = divDecimalStrings(
    String(Math.max(0, completionTokens)),
    "1000000",
    10
  );
  const inCost = mulDecimalStrings(inMillions, pricing.inputUsdPerMillion, 8);
  const outCost = mulDecimalStrings(outMillions, pricing.outputUsdPerMillion, 8);
  return addDecimalStrings(inCost, outCost, 8);
}

export function isAiBudgetExceeded(
  currentSpentUsd: string,
  maxBudgetUsd: string
): boolean {
  return compareDecimalStrings(currentSpentUsd, maxBudgetUsd) >= 0;
}

interface WorkersAiRawResponse {
  response?: string | null;
  tool_calls?: Array<{
    id?: string;
    name?: string;
    arguments?: unknown;
    function?: { name?: string; arguments?: unknown };
  }>;
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        function?: { name?: string; arguments?: unknown };
      }>;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
}

function extractInlineFunctionCalls(
  rawText: string,
  allowedToolNames: Set<string>
): { cleanedText: string; extractedCalls: ChatToolCall[] } {
  const extractedCalls: ChatToolCall[] = [];
  // Strip <think>...</think> blocks emitted by reasoning models (DeepSeek / Qwen)
  let cleanedText = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "");

  // Handle Llama 3.x inline <function=tool_name>{"arg":...}</function> syntax if emitted in text
  const fnRegex = /<function=([a-zA-Z0-9_]+)\s*>([\s\S]*?)<\/function>/g;
  cleanedText = cleanedText.replace(fnRegex, (_full, fnName: string, rawJson: string) => {
    const trimmedName = fnName.trim();
    if (allowedToolNames.has(trimmedName)) {
      const argsStr = rawJson.trim() || "{}";
      extractedCalls.push({
        id: `inline_${extractedCalls.length}_${crypto.randomUUID().slice(0, 8)}`,
        name: trimmedName,
        argumentsJson: argsStr,
      });
    }
    return "";
  });

  return { cleanedText: cleanedText.trim(), extractedCalls };
}

export class WorkersAiInferenceProvider implements AgentInferenceProvider {
  private readonly ai: Ai;
  private readonly model: string;
  private readonly fallbackModel?: string;

  constructor(
    ai: Ai,
    model = "@cf/openai/gpt-oss-120b",
    fallbackModel = "@cf/google/gemma-4-26b-a4b-it"
  ) {
    this.ai = ai;
    this.model = model;
    this.fallbackModel =
      fallbackModel && fallbackModel !== model ? fallbackModel : undefined;
  }

  private async runSingleModel(
    targetModel: string,
    messages: ProviderChatMessage[],
    formattedTools: Array<{
      type: "function";
      function: {
        name: string;
        description: string;
        parameters: Record<string, unknown>;
      };
    }>
  ): Promise<{ raw: WorkersAiRawResponse; modelUsed: string }> {
    const normalizedMessages = messages.map((m) => {
      if (m.role === "assistant") {
        return {
          ...m,
          content: typeof m.content === "string" ? m.content : "",
        };
      }
      return m;
    });

    const isSynthesisOnly = formattedTools.length === 0;
    const payload: Record<string, unknown> = {
      messages: normalizedMessages,
      tools: isSynthesisOnly ? undefined : formattedTools,
      max_tokens: 1024,
      temperature: isSynthesisOnly ? 0.35 : 0.15,
    };

    if (targetModel.includes("gpt-oss")) {
      payload.reasoning_effort = "low";
    }
    if (targetModel.includes("glm-")) {
      payload.chat_template_kwargs = { enable_thinking: false };
    }

    const raw = (await this.ai.run(
      targetModel as Parameters<Ai["run"]>[0],
      payload as Parameters<Ai["run"]>[1]
    )) as WorkersAiRawResponse;
    return { raw, modelUsed: targetModel };
  }

  async completeTurn(params: {
    messages: ProviderChatMessage[];
    tools: ToolDefinitionSpec[];
    signal?: AbortSignal;
  }): Promise<InferenceTurnResult> {
    if (params.signal?.aborted) {
      throw new Error("Inference aborted before execution");
    }

    const allowedNames = new Set(params.tools.map((t) => t.name));
    const formattedTools = params.tools.map((t) => ({
      type: "function" as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));

    const candidateModels = Array.from(
      new Set(
        [
          this.model,
          this.fallbackModel,
          "@cf/openai/gpt-oss-120b",
          "@cf/google/gemma-4-26b-a4b-it",
          "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          "@cf/zai-org/glm-4.7-flash",
        ].filter((m): m is string => Boolean(m))
      )
    );

    let raw: WorkersAiRawResponse | undefined;
    let activeModel = this.model;
    let lastErr: unknown;
    for (const candidate of candidateModels) {
      if (params.signal?.aborted) break;
      try {
        const res = await this.runSingleModel(
          candidate,
          params.messages,
          formattedTools
        );
        raw = res.raw;
        activeModel = res.modelUsed;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!raw) {
      throw lastErr ?? new Error("All Workers AI models failed");
    }

    const choiceMsg = raw.choices?.[0]?.message;
    const rawText =
      (typeof choiceMsg?.content === "string" ? choiceMsg.content : undefined) ??
      (typeof raw.response === "string" ? raw.response : "") ??
      "";

    const rawCalls = choiceMsg?.tool_calls ?? raw.tool_calls ?? [];
    const toolCalls: ChatToolCall[] = [];

    for (let i = 0; i < rawCalls.length; i++) {
      const call = rawCalls[i];
      const fnName = call.function?.name ?? (call as { name?: string }).name;
      if (!fnName || (allowedNames.size > 0 && !allowedNames.has(fnName))) {
        continue;
      }
      const rawArgs =
        call.function?.arguments ?? (call as { arguments?: unknown }).arguments ?? {};
      const argumentsJson =
        typeof rawArgs === "string" ? rawArgs : JSON.stringify(rawArgs);
      toolCalls.push({
        id: call.id ?? `call_${i}_${crypto.randomUUID().slice(0, 8)}`,
        name: fnName,
        argumentsJson,
      });
    }

    const { cleanedText, extractedCalls } = extractInlineFunctionCalls(
      rawText,
      allowedNames
    );
    if (toolCalls.length === 0 && extractedCalls.length > 0) {
      toolCalls.push(...extractedCalls);
    }

    const promptTokens = raw.usage?.prompt_tokens ?? 350;
    const completionTokens = raw.usage?.completion_tokens ?? 150;
    const estimatedCostUsd = estimateTurnCostUsd(
      activeModel,
      promptTokens,
      completionTokens
    );

    return {
      text: cleanedText,
      toolCalls,
      modelUsed: activeModel,
      promptTokens,
      completionTokens,
      estimatedCostUsd,
    };
  }
}
