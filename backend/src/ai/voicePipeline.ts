import { speakMoneyAmounts } from "../../../src/domain/moneySpeech";
import type { AccountRepository } from "../storage/repository";

const FINTECH_SPEECH_PROMPT =
  "Conversación financiera en español sobre Belo, USDT, USDC, ARGt, pesos argentinos, reales, Pix, belotag, CVU, CBU, alias, metas de ahorro, Lenovo, MacBook, dólares.";

/**
 * Dual-Model Speech-to-Text pipeline on Cloudflare Workers AI:
 * 1. Primary: `@cf/deepgram/nova-3` (ultra-low latency multilingual ASR).
 * 2. Fallback: `@cf/openai/whisper-large-v3-turbo` with fintech vocabulary prompt
 *    (rock-solid open-weight model in Spanish slang, numbers, and crypto terms).
 */
export async function transcribeAudioWithFallback(params: {
  ai: Ai;
  repo: AccountRepository;
  audioBase64: string;
  audioMimeType?: string;
}): Promise<{ transcript: string; modelUsed: string }> {
  const { ai, repo, audioBase64, audioMimeType } = params;
  const bin = atob(audioBase64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));

  // 1. Try Deepgram Nova-3 first for sub-300ms turnaround
  try {
    const stt = (await ai.run(
      "@cf/deepgram/nova-3" as Parameters<Ai["run"]>[0],
      {
        audio: {
          body: Array.from(bytes),
          contentType: audioMimeType || "audio/webm",
        },
        language: "es",
      } as unknown as Parameters<Ai["run"]>[1]
    )) as {
      text?: string;
      results?: {
        channels?: Array<{ alternatives?: Array<{ transcript?: string }> }>;
      };
    };

    const transcript =
      stt.text?.trim() ??
      stt.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ??
      "";
    if (transcript) {
      repo.recordAiSpend("0.0020", 0, 0);
      return { transcript, modelUsed: "@cf/deepgram/nova-3" };
    }
  } catch {
    // Fall through seamlessly to Whisper Large v3 Turbo
  }

  // 2. Fallback to OpenAI Whisper Large v3 Turbo on Workers AI
  const whisperRes = (await ai.run(
    "@cf/openai/whisper-large-v3-turbo" as Parameters<Ai["run"]>[0],
    {
      audio: audioBase64,
      task: "transcribe",
      language: "es",
      vad_filter: true,
      initial_prompt: FINTECH_SPEECH_PROMPT,
    } as unknown as Parameters<Ai["run"]>[1]
  )) as { text?: string };

  const whisperText = whisperRes.text?.trim() ?? "";
  if (whisperText) {
    repo.recordAiSpend("0.0005", 0, 0);
  }
  return {
    transcript: whisperText,
    modelUsed: "@cf/openai/whisper-large-v3-turbo",
  };
}

function cleanTextForSpeech(text: string): string {
  return speakMoneyAmounts(text)
    .replace(/[*_`#>]/g, "")
    .replace(/\bARGt\b/g, "pesos")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 340);
}

/**
 * PCM sample rate used for streamed TTS (aura-2-es `linear16`). Kept in one
 * place so the frontend Web Audio player can resample from the same value.
 */
export const AURA_PCM_SAMPLE_RATE = 16000;

/**
 * Natural Spanish Neural Text-to-Speech on Cloudflare Workers AI (`@cf/deepgram/aura-2-es`).
 * Returns base64-encoded MP3 audio or undefined if unavailable (client falls back to Web Speech TTS).
 */
export async function synthesizeSpanishSpeech(params: {
  ai: Ai;
  repo: AccountRepository;
  text: string;
}): Promise<string | undefined> {
  const spokenText = cleanTextForSpeech(params.text);
  if (!spokenText) return undefined;

  try {
    const ttsRaw = await params.ai.run(
      "@cf/deepgram/aura-2-es" as Parameters<Ai["run"]>[0],
      {
        text: spokenText,
        speaker: "nestor",
        encoding: "mp3",
      } as unknown as Parameters<Ai["run"]>[1]
    );

    let bytes: Uint8Array | null = null;
    if (ttsRaw instanceof ReadableStream) {
      const buf = await new Response(ttsRaw).arrayBuffer();
      bytes = new Uint8Array(buf);
    } else if (ttsRaw instanceof ArrayBuffer) {
      bytes = new Uint8Array(ttsRaw);
    } else if (ttsRaw instanceof Uint8Array) {
      bytes = ttsRaw;
    } else if (
      ttsRaw &&
      typeof ttsRaw === "object" &&
      "audio" in (ttsRaw as Record<string, unknown>)
    ) {
      const audioStr = String((ttsRaw as Record<string, unknown>).audio);
      if (audioStr) {
        params.repo.recordAiSpend("0.0060", 0, 0);
        return audioStr;
      }
    }

    if (bytes && bytes.byteLength > 64) {
      let bin = "";
      const chunkSize = 8192;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      params.repo.recordAiSpend("0.0060", 0, 0);
      return btoa(bin);
    }
  } catch {
    // Graceful degradation to client TTS
  }

  return undefined;
}

/**
 * Streamed Natural Spanish TTS (aura-2-es `linear16`): returns a Response whose
 * body is the raw 16-bit PCM stream, so the client can start playing the first
 * chunk as soon as it arrives instead of waiting for the whole MP3.
 */
export async function streamSpanishSpeech(params: {
  ai: Ai;
  repo: AccountRepository;
  text: string;
}): Promise<Response> {
  const spokenText = cleanTextForSpeech(params.text);
  if (!spokenText) return new Response(null, { status: 204 });

  try {
    const ttsRaw = (await params.ai.run(
      "@cf/deepgram/aura-2-es" as Parameters<Ai["run"]>[0],
      {
        text: spokenText,
        speaker: "nestor",
        encoding: "linear16",
      } as unknown as Parameters<Ai["run"]>[1]
    )) as ReadableStream<Uint8Array> | ArrayBuffer | Uint8Array;

    let body: BodyInit | null = null;
    if (ttsRaw instanceof ReadableStream) {
      body = ttsRaw as unknown as ReadableStream;
    } else if (ttsRaw instanceof ArrayBuffer) {
      body = ttsRaw;
    } else if (ttsRaw instanceof Uint8Array) {
      body = ttsRaw.buffer.slice(
        ttsRaw.byteOffset,
        ttsRaw.byteOffset + ttsRaw.byteLength
      ) as ArrayBuffer;
    }

    if (body) {
      params.repo.recordAiSpend("0.0060", 0, 0);
      return new Response(body, {
        headers: {
          "content-type": `audio/L16; rate=${AURA_PCM_SAMPLE_RATE}; channels=1`,
          "cache-control": "no-store",
        },
      });
    }
  } catch {
    // Falls back to 500; the client keeps its base64-MP3 fallback.
  }

  return new Response(null, { status: 500 });
}
