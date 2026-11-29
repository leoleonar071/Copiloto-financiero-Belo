import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "@/src/demo/format";
import { buildGoalFromDraft, DemoAction } from "@/src/demo/reducer";
import {
  getActiveGoals,
  getAvailableCents,
  getEssentialCommitmentsCents,
  getFlexibleCommitmentsCents,
  getYieldSummaryLabel,
} from "@/src/demo/selectors";
import type {
  AgentMessage,
  DemoState,
  GoalDraftProposal,
} from "@/src/demo/types";
import type { AgentContextScope } from "@/src/domain/contracts";
import { speakMoneyAmounts } from "@/src/domain/moneySpeech";
import { beloClient, CardOpsBackendError } from "@/src/services/beloClient";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { ActionButton } from "../ui/ActionButton";
import { AppIcon } from "../ui/AppIcon";
import { AppText, MoneyText } from "../ui/AppText";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { ContributionSheet } from "./ContributionSheet";
import { GoalDraftCard } from "./GoalDraftCard";

// Barge-in VAD tuning (calibrate acoustically if needed).
const BARGEIN_ENERGY_THRESHOLD = 18; // RMS threshold on byte time-domain data
const BARGEIN_MIN_MS = 350; // minimum continuous intentional speech before cutting

// End-of-turn VAD tuning (MediaRecorder path): silence after speech commits the turn.
const ENDPOINT_ENERGY_THRESHOLD = 14;
const ENDPOINT_MIN_SPEECH_MS = 260;
const ENDPOINT_SILENCE_MS = 950;

// Idle watchdog: if the call goes silent (no speech, no agent audio, no state
// change) for this long, we hang up automatically to stop burning Workers.
const IDLE_HANGUP_MS = 7000;

type VoiceState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "awaiting_decision";

type ListenMode = "hands_free" | "push_to_talk";

interface VoiceSessionModalProps {
  visible: boolean;
  onClose: () => void;
  state: DemoState;
  dispatch: React.Dispatch<DemoAction>;
  contextScope?: AgentContextScope;
  onOpenGoalWorkspace: () => void;
  onOpenMovements: () => void;
}

/**
 * Full-Screen Multimodal Conversational Voice Experience (CardOps Voice Live).
 * - Pre-loaded financial dossier: greets user by name with real liquidity, goals, and yield context.
 * - Dual STT/TTS: SpeechRecognition + MediaRecorder (`@cf/deepgram/nova-3` -> `@cf/openai/whisper-large-v3-turbo`)
 *   and Neural Spanish TTS (`@cf/deepgram/aura-2-es` -> Web Speech fallback).
 * - Zero dead air: speaks natural filler if web/MCP tools take >1.8s.
 * - Instant Barge-In: tapping Interrupt or speaking cancels audio in 0ms + aborts in-flight fetch.
 * - Live Decision Cards & ContributionSheet handoff: pauses mic while user reviews/authorizes,
 *   then automatically speaks confirmation/cancellation and resumes conversation!
 */
export function VoiceSessionModal({
  visible,
  onClose,
  state,
  dispatch,
  contextScope,
  onOpenGoalWorkspace,
  onOpenMovements,
}: VoiceSessionModalProps) {
  const { colors } = useThemeTokens();
  const insets = useSafeAreaInsets();

  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [listenMode, setListenMode] = useState<ListenMode>("hands_free");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [agentCaption, setAgentCaption] = useState("");
  const [latestEmbedded, setLatestEmbedded] =
    useState<AgentMessage["embeddedObject"]>(undefined);
  const [latestMessageId, setLatestMessageId] = useState<string | undefined>(
    undefined
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [subtitlesOn, setSubtitlesOn] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const listenModeRef = useRef(listenMode);
  listenModeRef.current = listenMode;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const authOpenRef = useRef(authModalOpen);
  authOpenRef.current = authModalOpen;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const abortRef = useRef<AbortController | null>(null);
  const audioElRef = useRef<{ pause: () => void } | null>(null);
  const stopListenRef = useRef<(() => void) | null>(null);
  const fillerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const afterSpeakRef = useRef<(() => void) | null>(null);
  const bargeInStopRef = useRef<(() => void) | null>(null);
  const hasGreetedRef = useRef(false);
  const orbPulse = useRef(new Animated.Value(1)).current;
  const lastActivityRef = useRef(Date.now());

  useEffect(() => {
    const active = voiceState === "speaking" || voiceState === "listening";
    if (!active) {
      orbPulse.stopAnimation();
      orbPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbPulse, {
          toValue: 0.82,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(orbPulse, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [voiceState, orbPulse]);
  const trackedProposalRef = useRef<{ id: string; status: string } | null>(
    null
  );

  const isDemo = state.dataSourceMode === "demo";
  const availableCents = getAvailableCents(state);
  const commitmentsCents =
    getEssentialCommitmentsCents(state) + getFlexibleCommitmentsCents(state);
  const activeGoals = getActiveGoals(state);
  const yieldLabel = getYieldSummaryLabel(state);

  const stopAllSpeechAndAudio = useCallback(() => {
    if (fillerTimerRef.current) {
      clearTimeout(fillerTimerRef.current);
      fillerTimerRef.current = null;
    }
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
      } catch {}
      audioElRef.current = null;
    }
    if (
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }, []);

  const stopListening = useCallback(() => {
    if (stopListenRef.current) {
      try {
        stopListenRef.current();
      } catch {}
      stopListenRef.current = null;
    }
  }, []);

  const finishPendingSpeech = useCallback(() => {
    if (afterSpeakRef.current) {
      const f = afterSpeakRef.current;
      afterSpeakRef.current = null;
      f();
    }
  }, []);

  const stopBargeInListener = useCallback(() => {
    if (bargeInStopRef.current) {
      try {
        bargeInStopRef.current();
      } catch {}
      bargeInStopRef.current = null;
    }
  }, []);

  const interruptEverything = useCallback(() => {
    stopAllSpeechAndAudio();
    stopListening();
    stopBargeInListener();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    finishPendingSpeech();
  }, [
    stopAllSpeechAndAudio,
    stopListening,
    stopBargeInListener,
    finishPendingSpeech,
  ]);

  // Any user/agent activity refreshes the idle countdown.
  useEffect(() => {
    lastActivityRef.current = Date.now();
  }, [voiceState, liveTranscript, agentCaption, muted, visible]);

  // Idle watchdog: hang up automatically after IDLE_HANGUP_MS of silence so an
  // abandoned call doesn't keep the mic open or keep paying for Workers.
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => {
      const active =
        voiceState === "thinking" ||
        voiceState === "speaking" ||
        voiceState === "awaiting_decision";
      if (!active && Date.now() - lastActivityRef.current >= IDLE_HANGUP_MS) {
        interruptEverything();
        onClose();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [visible, voiceState, interruptEverything, onClose]);

  // Listen for the user's voice while the assistant is speaking, so an
  // intentional utterance interrupts playback (barge-in) and resumes listening.
  // Uses an echo-cancelled audio energy VAD (NOT SpeechRecognition) so the
  // agent never interrupts itself by hearing its own voice.
  const startBargeInListener = useCallback(() => {
    stopBargeInListener();
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    if (!navigator.mediaDevices?.getUserMedia) return;

    navigator.mediaDevices
      .getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      .then((stream) => {
        const w = window as unknown as Record<string, unknown>;
        const AudioCtxCtor = (w.AudioContext || w.webkitAudioContext) as
          | (new () => {
              createMediaStreamSource: (s: MediaStream) => {
                connect: (n: unknown) => void;
              };
              createAnalyser: () => {
                fftSize: number;
                frequencyBinCount: number;
                getByteTimeDomainData: (arr: Uint8Array) => void;
              };
              close: () => Promise<void>;
            })
          | undefined;
        if (!AudioCtxCtor) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const audioCtx = new AudioCtxCtor();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let aboveMs = 0;
        let last = performance.now();
        let triggered = false;
        let rafId = 0;

        const tick = () => {
          if (triggered) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = data[i] - 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          const now = performance.now();
          aboveMs = rms > BARGEIN_ENERGY_THRESHOLD ? aboveMs + (now - last) : 0;
          last = now;
          if (aboveMs >= BARGEIN_MIN_MS) {
            triggered = true;
            stopBargeInListener();
            interruptEverything();
            return;
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);

        bargeInStopRef.current = () => {
          cancelAnimationFrame(rafId);
          stream.getTracks().forEach((t) => t.stop());
          void audioCtx.close().catch(() => {});
        };
      })
      .catch(() => {
        // No barge-in available; the tap-to-interrupt still works.
      });
  }, [stopBargeInListener, interruptEverything]);

  // Speak text via Neural Cloudflare Aura-2-ES base64 MP3 or Web Speech fallback
  const speakTextAndThen = useCallback(
    async (
      text: string,
      audioBase64: string | undefined,
      afterSpeak: () => void
    ) => {
      if (!visibleRef.current) return;
      stopAllSpeechAndAudio();
      setAgentCaption(text);
      setVoiceState("speaking");

      const finish = () => {
        afterSpeakRef.current = null;
        stopBargeInListener();
        if (!visibleRef.current) return;
        afterSpeak();
      };
      afterSpeakRef.current = finish;

      if (
        Platform.OS === "web" &&
        typeof window !== "undefined" &&
        audioBase64
      ) {
        try {
          const AudioCtor = (
            window as unknown as {
              Audio: new (src: string) => {
                play: () => Promise<void>;
                pause: () => void;
                onended: (() => void) | null;
                onerror: (() => void) | null;
              };
            }
          ).Audio;
          const player = new AudioCtor(`data:audio/mp3;base64,${audioBase64}`);
          audioElRef.current = player;
          player.onended = finish;
          player.onerror = finish;
          await player.play();
          startBargeInListener();
          return;
        } catch {
          // Fall through to browser speechSynthesis
        }
      }

      if (
        Platform.OS === "web" &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window
      ) {
        try {
          const clean = speakMoneyAmounts(text)
            .replace(/[*_`#>]/g, "")
            .slice(0, 320);
          const utter = new window.SpeechSynthesisUtterance(clean);
          utter.lang = "es-AR";
          utter.rate = 1.04;
          utter.onend = finish;
          utter.onerror = finish;
          window.speechSynthesis.speak(utter);
          startBargeInListener();
          return;
        } catch {
          finish();
          return;
        }
      }

      setTimeout(finish, 1800);
    },
    [stopAllSpeechAndAudio, startBargeInListener, stopBargeInListener]
  );

  // Streamed neural TTS: plays the PCM stream as it arrives (no full-file wait).
  // Falls back to the base64-MP3 path if streaming is unavailable or fails, so
  // the voice never breaks.
  const speakStreamedText = useCallback(
    async (text: string, afterSpeak: () => void) => {
      if (!visibleRef.current) return;

      const finish = () => {
        afterSpeakRef.current = null;
        stopBargeInListener();
        if (!visibleRef.current) return;
        afterSpeak();
      };

      const fallback = async () => {
        afterSpeakRef.current = null;
        const tts = await beloClient.synthesizeSpeechOnly(text).catch(() => null);
        if (!visibleRef.current) return;
        await speakTextAndThen(text, tts?.audioBase64, afterSpeak);
      };

      if (Platform.OS !== "web" || typeof window === "undefined") {
        await fallback();
        return;
      }

      stopAllSpeechAndAudio();
      setAgentCaption(text);
      setVoiceState("speaking");
      afterSpeakRef.current = finish;

      const w = window as unknown as Record<string, unknown>;
      const AudioCtxCtor = (w.AudioContext || w.webkitAudioContext) as
        | (new () => {
            readonly currentTime: number;
            readonly state: string;
            resume: () => Promise<void>;
            close: () => Promise<void>;
            createBuffer: (
              channels: number,
              length: number,
              sampleRate: number
            ) => {
              duration: number;
              copyToChannel: (src: Float32Array, channel: number) => void;
            };
            createBufferSource: () => {
              buffer: unknown;
              connect: (destination: unknown) => void;
              start: (when: number) => void;
            };
            destination: unknown;
          })
        | undefined;

      if (!AudioCtxCtor) {
        await fallback();
        return;
      }

      try {
        const audioCtx = new AudioCtxCtor();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }

        const controller = new AbortController();
        abortRef.current = controller;

        const res = await beloClient.streamSpeech(text, controller.signal);
        if (!res.body) throw new Error("sin stream de audio");

        const reader = res.body.getReader();
        const SAMPLE_RATE = 16000;
        let nextTime = audioCtx.currentTime + 0.06;
        let stopped = false;

        const stopNow = () => {
          if (stopped) return;
          stopped = true;
          try {
            void reader.cancel().catch(() => {});
          } catch {}
          try {
            void audioCtx.close().catch(() => {});
          } catch {}
        };
        audioElRef.current = { pause: stopNow };

        const schedule = (bytes: Uint8Array) => {
          if (stopped) return;
          const copy = new Uint8Array(bytes);
          const sampleCount = Math.floor(copy.byteLength / 2);
          if (sampleCount <= 0) return;
          const pcm = new Int16Array(copy.buffer, 0, sampleCount);
          const float = new Float32Array(sampleCount);
          for (let i = 0; i < sampleCount; i++) {
            float[i] = pcm[i] / 32768;
          }
          const buf = audioCtx.createBuffer(1, sampleCount, SAMPLE_RATE);
          buf.copyToChannel(float, 0);
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          src.connect(audioCtx.destination);
          const startAt = Math.max(nextTime, audioCtx.currentTime);
          src.start(startAt);
          nextTime = startAt + buf.duration;
        };

        // Barge-in on while the first chunks are still arriving.
        startBargeInListener();

        for (;;) {
          if (controller.signal.aborted) {
            stopNow();
            return; // interruptEverything already invoked finish
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (value) schedule(value);
        }

        // Natural end: wait until the scheduled audio has played out.
        while (audioCtx.currentTime < nextTime - 0.03) {
          await new Promise((r) => setTimeout(r, 80));
        }
        stopNow();
        finish();
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        await fallback();
      }
    },
    [stopAllSpeechAndAudio, stopBargeInListener, startBargeInListener, speakTextAndThen]
  );

  const speakShortBrowserCue = useCallback((cue: string) => {
    // Visual-only filler: keeps a single vocal identity by never mixing the
    // browser's robotic speechSynthesis voice with the neural assistant voice.
    setAgentCaption(cue);
  }, []);

  // Spoken progress feedback using the SAME neural TTS (single vocal identity).
  // Fires only when a turn is taking longer than the threshold; never a second LLM.
  const speakProgress = useCallback(
    (cue: string) => {
      if (!visibleRef.current) return;
      setAgentCaption(cue);
      beloClient
        .synthesizeSpeechOnly(cue)
        .then((tts) => {
          if (!visibleRef.current) return;
          void speakTextAndThen(cue, tts.audioBase64, () => {});
        })
        .catch(() => {});
    },
    [speakTextAndThen]
  );

  const startListeningTurn = useCallback(() => {
    if (!visibleRef.current || authOpenRef.current || mutedRef.current) return;
    stopAllSpeechAndAudio();
    stopListening();
    setLiveTranscript("");
    setVoiceState("listening");

    if (Platform.OS !== "web" || typeof window === "undefined") {
      setAgentCaption(
        "El dictado directo en vivo requiere navegador compatible con micrófono."
      );
      setVoiceState("idle");
      return;
    }

    const win = window as unknown as Record<string, unknown>;
    const SpeechRecCtor = (win.SpeechRecognition ||
      win.webkitSpeechRecognition) as
      | (new () => {
          lang: string;
          interimResults: boolean;
          continuous: boolean;
          maxAlternatives: number;
          onresult:
            | ((ev: {
                results: ArrayLike<
                  ArrayLike<{ transcript: string }> & { isFinal?: boolean }
                >;
              }) => void)
            | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        })
      | undefined;

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = "es-AR";
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 1;

        let accumulated = "";
        let silenceTimer: ReturnType<typeof setTimeout> | null = null;
        let submitted = false;

        const submitCaptured = (finalStr: string) => {
          if (submitted) return;
          const clean = finalStr.trim();
          if (!clean) return;
          submitted = true;
          if (silenceTimer) clearTimeout(silenceTimer);
          try {
            rec.stop();
          } catch {}
          stopListenRef.current = null;
          void processVoiceSubmission({ transcript: clean });
        };

        rec.onresult = (ev) => {
          let finalText = "";
          let interimText = "";
          for (let i = 0; i < ev.results.length; i++) {
            const res = ev.results[i];
            const t = res?.[0]?.transcript ?? "";
            if (res?.isFinal) {
              finalText += `${t} `;
            } else {
              interimText += `${t} `;
            }
          }
          // Live caption shows everything; only FINAL text is ever submitted.
          setLiveTranscript((finalText + interimText).trim());
          // Endpointing no longer depends on the browser's `isFinal` flag (which
          // is unreliable on Android Chrome): any spoken text arms the silence
          // timer, so the turn commits automatically in hands-free mode.
          accumulated = (finalText + interimText).trim();

          if (listenModeRef.current === "hands_free" && accumulated.length >= 2) {
            if (silenceTimer) clearTimeout(silenceTimer);
            // Endpoint only after a final segment, with a short confirmation pause.
            silenceTimer = setTimeout(() => {
              submitCaptured(accumulated);
            }, 1200);
          }
        };

        rec.onerror = () => {
          if (silenceTimer) clearTimeout(silenceTimer);
          stopListenRef.current = null;
          if (!submitted) {
            setVoiceState("idle");
          }
        };

        rec.onend = () => {
          if (silenceTimer) clearTimeout(silenceTimer);
          stopListenRef.current = null;
          if (!submitted && accumulated.trim().length >= 2) {
            submitCaptured(accumulated);
          } else if (!submitted && visibleRef.current) {
            setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
          }
        };

        stopListenRef.current = () => {
          if (silenceTimer) clearTimeout(silenceTimer);
          rec.stop();
        };

        rec.start();
        return;
      } catch {
        // Fallback to MediaRecorder -> Cloudflare Nova-3 / Whisper below
      }
    }

    // Fallback: MediaRecorder -> Cloudflare Workers AI STT (`nova-3` -> `whisper-large-v3-turbo`)
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
      navigator.mediaDevices
        .getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        .then((stream) => {
          const recorder = new MediaRecorder(stream);
          const chunks: BlobPart[] = [];
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) chunks.push(e.data);
          };

          // End-of-turn VAD on the SAME mic stream (no second getUserMedia):
          // silence after actual speech commits the turn automatically.
          let stopVad = () => {};
          const w = window as unknown as Record<string, unknown>;
          const AudioCtxCtor = (w.AudioContext || w.webkitAudioContext) as
            | (new () => {
                createMediaStreamSource: (s: MediaStream) => {
                  connect: (n: unknown) => void;
                };
                createAnalyser: () => {
                  fftSize: number;
                  frequencyBinCount: number;
                  getByteTimeDomainData: (arr: Uint8Array) => void;
                };
                close: () => Promise<void>;
              })
            | undefined;
          if (AudioCtxCtor) {
            const audioCtx = new AudioCtxCtor();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            let speakingMs = 0;
            let silentMs = 0;
            let last = performance.now();
            let rafId = 0;

            const tick = () => {
              analyser.getByteTimeDomainData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) {
                const v = data[i] - 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / data.length);
              const now = performance.now();
              if (rms > ENDPOINT_ENERGY_THRESHOLD) {
                speakingMs += now - last;
                silentMs = 0;
              } else {
                silentMs += now - last;
              }
              last = now;
              if (speakingMs >= ENDPOINT_MIN_SPEECH_MS && silentMs >= ENDPOINT_SILENCE_MS) {
                if (recorder.state !== "inactive") recorder.stop();
                return;
              }
              rafId = requestAnimationFrame(tick);
            };
            rafId = requestAnimationFrame(tick);
            stopVad = () => {
              cancelAnimationFrame(rafId);
              void audioCtx.close().catch(() => {});
            };
          }

          recorder.onstop = () => {
            stopVad();
            stream.getTracks().forEach((t) => t.stop());
            stopListenRef.current = null;
            const blob = new Blob(chunks, {
              type: recorder.mimeType || "audio/webm",
            });
            const reader = new FileReader();
            reader.onloadend = () => {
              const resStr = typeof reader.result === "string" ? reader.result : "";
              const base64 = resStr.includes(",") ? resStr.split(",")[1] : "";
              if (base64) {
                void processVoiceSubmission({
                  audioBase64: base64,
                  audioMimeType: blob.type || "audio/webm",
                });
              } else {
                setVoiceState("idle");
              }
            };
            reader.readAsDataURL(blob);
          };

          const maxClipTimer = setTimeout(() => {
            if (recorder.state !== "inactive") recorder.stop();
          }, 8000);

          stopListenRef.current = () => {
            clearTimeout(maxClipTimer);
            stopVad();
            if (recorder.state !== "inactive") recorder.stop();
          };
          recorder.start();
        })
        .catch(() => {
          setAgentCaption(
            "No pudimos acceder al micrófono. Revisa los permisos del navegador."
          );
          setVoiceState("idle");
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopAllSpeechAndAudio, stopListening]);

  const resumeAfterSpeech = useCallback(
    (needsHumanDecision: boolean) => {
      if (needsHumanDecision) {
        setVoiceState("awaiting_decision");
        return;
      }
      if (listenModeRef.current === "hands_free" && !authOpenRef.current) {
        startListeningTurn();
      } else {
        setVoiceState("idle");
      }
    },
    [startListeningTurn]
  );

  const processVoiceSubmission = async (input: {
    transcript?: string;
    audioBase64?: string;
    audioMimeType?: string;
  }) => {
    const snap = stateRef.current;
    const spokenPreview = input.transcript?.trim() ?? "";

    // Fast local voice cancellation check if user says "para / silencio / basta"
    if (/^(para|par[aá]|basta|silencio|detente|corta)\s*[.!]?$/i.test(spokenPreview)) {
      interruptEverything();
      setAgentCaption("Listo, me detuve. Toca el micrófono cuando quieras seguir.");
      setVoiceState("idle");
      return;
    }

    setVoiceState("thinking");
    setAgentCaption("Procesando…");

    // Demo mode local conversational simulation
    if (snap.dataSourceMode === "demo") {
      const txt = spokenPreview || "¿Cuánto saldo libre tengo?";
      dispatch({ type: "SEND_AGENT_MESSAGE", text: txt });
      setTimeout(() => {
        const updatedMsgs = stateRef.current.agentMessages;
        const lastAgent = updatedMsgs[updatedMsgs.length - 1];
        const reply =
          lastAgent?.text ??
          `Tienes ${formatMoney(getAvailableCents(stateRef.current))} disponibles hoy.`;
        setLatestEmbedded(lastAgent?.embeddedObject);
        setLatestMessageId(lastAgent?.id);
        const hasDecision =
          lastAgent?.embeddedObject?.kind === "proposal_preview" ||
          lastAgent?.embeddedObject?.kind === "goal_draft_preview" ||
          lastAgent?.embeddedObject?.kind === "goal_update_preview";
        void speakTextAndThen(reply, undefined, () =>
          resumeAfterSpeech(hasDecision)
        );
      }, 350);
      return;
    }

    // Live mode with AbortController + Zero-Dead-Air spoken filler
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    if (spokenPreview) {
      dispatch({ type: "APPEND_USER_MESSAGE", text: spokenPreview });
    }

    const looksLikeWebSearch =
      /\b(oferta|precio|busca|buscar|tienda|comprar|mercado|barat|notebook|laptop|celular)\b/i.test(
        spokenPreview
      );

    const progressCue = /(ingreso|ingresos|salario|sueldo|cobro|gano)/i.test(
      spokenPreview
    )
      ? "Un momento, voy a revisar tus ingresos"
      : /(saldo|disponible|cuanto tengo|cuánto tengo|cuanta plata)/i.test(
            spokenPreview
          )
        ? "Déjame comprobar cuánto tenés disponible"
        : /(movimiento|movimientos|gasto|gastos|transaccion|transacción)/i.test(
              spokenPreview
            )
          ? "Voy a revisar tus últimos movimientos"
          : /(meta|comprar|notebook|laptop|precio|presupuesto)/i.test(
                spokenPreview
              )
            ? "Déjame ver si encaja con tu presupuesto"
            : looksLikeWebSearch
              ? "Dame unos segundos, estoy buscando opciones"
              : "Dame un momento, estoy revisando";

    fillerTimerRef.current = setTimeout(() => {
      if (controller.signal.aborted) return;
      speakProgress(progressCue);
    }, 800);

    try {
      const res = await beloClient.sendVoiceTurn({
        transcript: spokenPreview || undefined,
        audioBase64: input.audioBase64,
        audioMimeType: input.audioMimeType,
        synthesizeAudio: false,
        state: snap,
        contextScope,
        signal: controller.signal,
      });

      if (fillerTimerRef.current) {
        clearTimeout(fillerTimerRef.current);
        fillerTimerRef.current = null;
      }
      if (controller.signal.aborted) return;

      if (!spokenPreview && res.transcript) {
        setLiveTranscript(res.transcript);
        dispatch({ type: "APPEND_USER_MESSAGE", text: res.transcript });
      }

      dispatch({ type: "RECEIVE_LIVE_AGENT_REPLY", response: res.chat });

      const emb = res.chat.embeddedObject;
      setLatestEmbedded(emb);
      setLatestMessageId(`voice-msg-${Date.now()}`);

      const needsDecision =
        (res.chat.activeProposal?.status === "pendingApproval" ||
          emb?.kind === "proposal_preview" ||
          emb?.kind === "goal_draft_preview" ||
          emb?.kind === "goal_update_preview");

      if (res.chat.activeProposal?.id) {
        trackedProposalRef.current = {
          id: res.chat.activeProposal.id,
          status: res.chat.activeProposal.status,
        };
      }

      await speakStreamedText(res.chat.replyText, () =>
        resumeAfterSpeech(Boolean(needsDecision))
      );
    } catch (err) {
      if (fillerTimerRef.current) {
        clearTimeout(fillerTimerRef.current);
        fillerTimerRef.current = null;
      }
      if (err instanceof CardOpsBackendError && err.code === "ABORTED") {
        return;
      }
      const friendlyErr =
        err instanceof CardOpsBackendError && err.code === "EMPTY_VOICE"
          ? "Disculpa, no alcancé a escucharte bien. ¿Me lo repites?"
          : err instanceof Error
            ? err.message
            : "Tuvimos un corte de red momentáneo. ¿Probamos de nuevo?";
      await speakTextAndThen(friendlyErr, undefined, () =>
        resumeAfterSpeech(false)
      );
    }
  };

  // Warm personalized greeting on session open using pre-loaded financial dossier
  useEffect(() => {
    if (!visible) {
      interruptEverything();
      hasGreetedRef.current = false;
      setLatestEmbedded(undefined);
      setLiveTranscript("");
      setAgentCaption("");
      setAuthModalOpen(false);
      setVoiceState("idle");
      setMuted(false);
      setSubtitlesOn(true);
      setSettingsOpen(false);
      return;
    }

    if (hasGreetedRef.current) return;
    hasGreetedRef.current = true;

    const goalSnippet =
      activeGoals.length > 0
        ? ` Tu meta «${activeGoals[0].title}» está activa.`
        : "";
    const buildGreeting = (name?: string | null) => {
      const clean = name?.trim();
      if (!clean || clean === "Titular") {
        return "Hola. Antes de seguir, ¿cómo preferís que te llame?";
      }
      return `Hola ${clean.split(" ")[0]}.${goalSnippet} ¿Qué revisamos o preparamos?`;
    };
    const speakGreeting = (greeting: string) => {
      if (!visibleRef.current) return;
      void speakTextAndThen(greeting, undefined, () => resumeAfterSpeech(false));
    };

    if (!isDemo) {
      // Fetch the real context (preferred name from SQLite) BEFORE greeting, so
      // we never use the demo default name and never claim stale balances.
      beloClient
        .fetchLiveContext()
        .then((ctx) => {
          if (!visibleRef.current) return;
          const greeting = buildGreeting(ctx.userName);
          beloClient
            .synthesizeSpeechOnly(greeting)
            .then((tts) => {
              if (!visibleRef.current) return;
              void speakTextAndThen(greeting, tts.audioBase64, () =>
                resumeAfterSpeech(false)
              );
            })
            .catch(() => speakGreeting(greeting));
        })
        .catch(() => {
          if (!visibleRef.current) return;
          speakGreeting(buildGreeting(undefined));
        });
    } else {
      speakGreeting(buildGreeting(state.userName));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Watch activeProposal transitions so when user authorizes/cancels in ContributionSheet,
  // the voice agent automatically speaks the outcome and continues the conversation!
  useEffect(() => {
    if (!visible) return;
    const current = state.activeProposal;
    if (!current) return;

    const prev = trackedProposalRef.current;
    if (!prev || prev.id !== current.id) {
      trackedProposalRef.current = { id: current.id, status: current.status };
      return;
    }

    if (prev.status !== current.status) {
      trackedProposalRef.current = { id: current.id, status: current.status };

      if (current.status === "confirmed") {
        setAuthModalOpen(false);
        setLatestEmbedded(undefined);
        const amt =
          current.preview?.sourceAmountLabel ?? formatMoney(current.amountCents);
        const dst = current.preview?.recipientLabel;
        const msg = `¡Perfecto! Ya quedó realizada la operación de ${amt}${dst ? ` para ${dst}` : ""}. Tu nuevo saldo libre es ${formatMoney(getAvailableCents(state))}. ¿Seguimos con algo más?`;
        void speakTextAndThen(msg, undefined, () => resumeAfterSpeech(false));
      } else if (current.status === "rejected" || current.status === "failed") {
        setAuthModalOpen(false);
        setLatestEmbedded(undefined);
        const msg =
          current.status === "rejected"
            ? "Entendido, cancelamos la operación y no salió dinero de tu cuenta. ¿Qué otra cosa quieres hacer?"
            : "La operación no se completó o venció el tiempo en Belo; tu dinero sigue intacto. ¿Quieres que la coticemos de nuevo?";
        void speakTextAndThen(msg, undefined, () => resumeAfterSpeech(false));
      }
    }
  }, [state, state.activeProposal, visible, speakTextAndThen, resumeAfterSpeech]);

  const handleConfirmGoalInVoice = async (draft: GoalDraftProposal) => {
    stopListening();
    const existing = draft.goalId
      ? state.goals.find((g) => g.id === draft.goalId)
      : undefined;
    const builtGoal = buildGoalFromDraft(draft, existing, state.dataSourceMode);

    dispatch({
      type: "APPLY_GOAL_DRAFT",
      draft: { ...draft, goalId: builtGoal.id },
      messageId: latestMessageId,
    });

    if (!isDemo) {
      try {
        const saved = await beloClient.saveGoal({
          action: draft.mode === "archive" ? "archive" : "upsert",
          goal: builtGoal,
        });
        dispatch({
          type: "SYNC_SAVED_GOALS",
          goals: saved.goals,
          activeGoal: saved.goal,
        });
      } catch {}
    }

    setLatestEmbedded(undefined);
    const confirmSpeech =
      draft.mode === "archive"
        ? `Listo, archivé la meta «${builtGoal.title}». ¿Hacemos algo más?`
        : draft.mode === "update"
          ? `¡Excelente! Ya actualicé tu meta «${builtGoal.title}». ¿Quieres que busquemos ofertas o revisamos otra cosa?`
          : `¡Perfecto! Tu meta «${builtGoal.title}» por ${formatMoney(builtGoal.targetCents)} ya quedó creada y visible en Metas. ¿Quieres que busque ofertas reales ahora o necesitas algo más?`;

    void speakTextAndThen(confirmSpeech, undefined, () =>
      resumeAfterSpeech(false)
    );
  };

  const handleCancelPendingProposalFromCard = () => {
    if (state.activeProposal) {
      dispatch({
        type: "REJECT_PROPOSAL",
        proposalId: state.activeProposal.id,
      });
    }
    setLatestEmbedded(undefined);
  };

  const handleMicToggle = useCallback(() => {
    if (mutedRef.current) {
      setMuted(false);
      startListeningTurn();
      return;
    }
    if (voiceState === "listening") {
      stopListening();
      setMuted(true);
      setVoiceState("idle");
      return;
    }
    if (voiceState === "speaking" || voiceState === "thinking") {
      interruptEverything();
      startListeningTurn();
      return;
    }
    startListeningTurn();
  }, [voiceState, startListeningTurn, stopListening, interruptEverything]);

  const orbToneColor =
    muted
      ? colors.meta
      : voiceState === "listening"
        ? colors.iconPositiveFg
        : voiceState === "thinking"
          ? colors.textWarning
          : voiceState === "speaking"
            ? colors.text
            : voiceState === "awaiting_decision"
              ? colors.iconPositiveFg
              : colors.meta;

  const statusBadgeText = muted
    ? "SILENCIADO · TOCA PARA HABLAR"
    : voiceState === "listening"
      ? "ESCUCHANDO…"
      : voiceState === "thinking"
        ? "ANALIZANDO EN VIVO…"
        : voiceState === "speaking"
          ? "CARDOPS HABLANDO · TOCA PARA INTERRUMPIR"
          : voiceState === "awaiting_decision"
            ? "ESPERANDO TU CONFIRMACIÓN EN PANTALLA"
            : "PAUSADO · TOCA EL MICRÓFONO PARA HABLAR";

  const hasPendingMoneyCard =
    state.activeProposal &&
    (state.activeProposal.status === "pendingApproval" ||
      state.activeProposal.status === "awaiting_2fa") &&
    (latestEmbedded?.kind === "proposal_preview" ||
      voiceState === "awaiting_decision");

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: colors.canvas,
            paddingTop: Math.max(insets.top, spacing.s4),
            paddingBottom: Math.max(insets.bottom, spacing.s5),
          },
        ]}
      >
        <View style={styles.constrained}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.liveBadge}>
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: colors.iconPositiveFg },
                ]}
              />
              <AppText role="demoBadge" tone="positive">
                {isDemo ? "VOZ DEMO" : "VOZ EN VIVO · BELO MCP"}
              </AppText>
            </View>

            <View style={styles.topBarActions}>
              <Pressable
                onPress={() => setSettingsOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel="Ajustes de voz"
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <AppIcon name="settings" size={18} color={colors.text} />
              </Pressable>

              <Pressable
                onPress={() => {
                  interruptEverything();
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel="Salir del modo conversacional"
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <AppIcon name="close" size={18} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {/* Secondary settings (listen mode + subtitles), hidden by default */}
          {settingsOpen ? (
            <View
              style={[
                styles.settingsCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            >
              <AppText role="rowMetadata" tone="muted">
                Modo de escucha
              </AppText>
              <SegmentedTabs
                options={[
                  { value: "hands_free", label: "Manos libres" },
                  { value: "push_to_talk", label: "Tocar para hablar" },
                ]}
                value={listenMode}
                onChange={(m) => setListenMode(m)}
              />
              <Pressable
                onPress={() => setSubtitlesOn((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel="Mostrar u ocultar subtítulos"
                style={styles.settingsRow}
              >
                <AppText role="rowTitle" style={{ flex: 1 }}>
                  Subtítulos
                </AppText>
                <AppIcon
                  name={subtitlesOn ? "check" : "close"}
                  size={16}
                  color={subtitlesOn ? colors.iconPositiveFg : colors.meta}
                />
              </Pressable>
            </View>
          ) : null}

          {/* Pre-loaded Financial Context Strip */}
          <View
            style={[
              styles.dossierStrip,
              {
                backgroundColor: colors.surface,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <View style={styles.dossierItem}>
              <AppText role="rowMetadata" tone="muted">
                Saldo libre
              </AppText>
              <MoneyText cents={availableCents} role="stateLabel" />
            </View>
            <View
              style={[styles.dossierDivider, { backgroundColor: colors.line }]}
            />
            <View style={styles.dossierItem}>
              <AppText role="rowMetadata" tone="muted">
                Rendimiento
              </AppText>
              <AppText role="stateLabel" numberOfLines={1}>
                {yieldLabel === "Sin rendimientos activos" ? "0%" : "Activo"}
              </AppText>
            </View>
            <View
              style={[styles.dossierDivider, { backgroundColor: colors.line }]}
            />
            <View style={styles.dossierItem}>
              <AppText role="rowMetadata" tone="muted">
                Metas activas
              </AppText>
              <AppText role="stateLabel" numeric>
                {String(activeGoals.length)}
              </AppText>
            </View>
          </View>

          <ScrollView
            style={styles.centerScroll}
            contentContainerStyle={styles.centerContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Interactive Orb (Tap to barge-in / interrupt or toggle mic) */}
            <Animated.View style={{ opacity: orbPulse }}>
              <View style={[styles.orbRing, { borderColor: orbToneColor }]}>
                <Pressable
                  onPress={handleMicToggle}
                  accessibilityRole="button"
                  accessibilityLabel="Control central de voz e interrupción"
                  style={[
                    styles.orbOuter,
                    {
                      borderColor: orbToneColor,
                      backgroundColor: colors.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.orbInner,
                      {
                        backgroundColor:
                          voiceState === "listening"
                            ? colors.iconPositiveBg
                            : colors.raised,
                      },
                    ]}
                  >
                    <AppIcon
                      name={
                        voiceState === "speaking"
                          ? "volume"
                          : voiceState === "awaiting_decision"
                            ? "shieldCheck"
                            : "mic"
                      }
                      size={30}
                      color={orbToneColor}
                    />
                  </View>
                </Pressable>
              </View>
            </Animated.View>

            <AppText
              role="demoBadge"
              tone={
                voiceState === "listening" || voiceState === "awaiting_decision"
                  ? "positive"
                  : voiceState === "thinking"
                    ? "warning"
                    : "muted"
              }
              style={[
                styles.stateLabel,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            >
              {statusBadgeText}
            </AppText>

            {/* Agent Spoken Caption */}
            {agentCaption && subtitlesOn ? (
              <View
                style={[
                  styles.captionCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <AppText role="rowTitle" style={styles.agentCaption}>
                  {agentCaption}
                </AppText>
              </View>
            ) : null}

            {/* User Live Transcript */}
            {liveTranscript && subtitlesOn ? (
              <View
                style={[
                  styles.userBubble,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <AppText role="rowMetadata" tone="muted">
                  Tú dijiste: «{liveTranscript}»
                </AppText>
              </View>
            ) : null}

            {/* LIVE DECISION OVERLAY 1: Money Transfer / Swap / Pix Authorization Card */}
            {hasPendingMoneyCard && state.activeProposal ? (
              <View
                style={[
                  styles.decisionCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.focus,
                  },
                ]}
              >
                <View style={styles.decisionHeader}>
                  <AppIcon
                    name="shieldCheck"
                    size={18}
                    color={colors.iconPositiveFg}
                  />
                  <AppText role="rowTitle" style={{ flex: 1 }}>
                    Confirmar operación preparada
                  </AppText>
                </View>

                <AppText role="kvAmount" numeric>
                  {state.activeProposal.preview?.sourceAmountLabel ??
                    formatMoney(state.activeProposal.amountCents)}
                  {state.activeProposal.preview?.recipientLabel
                    ? ` → ${state.activeProposal.preview.recipientLabel}`
                    : state.activeProposal.preview?.targetAmountLabel
                      ? ` → ${state.activeProposal.preview.targetAmountLabel}`
                      : ""}
                </AppText>

                <AppText role="rowMetadata" tone="muted">
                  Por seguridad, ningún movimiento de dinero se ejecuta solo por
                  voz. Revísalo y autorízalo aquí.
                </AppText>

                <View style={styles.decisionActions}>
                  <ActionButton
                    label="Revisar y autorizar"
                    variant="confirm"
                    onPress={() => {
                      stopListening();
                      stopAllSpeechAndAudio();
                      setAuthModalOpen(true);
                    }}
                  />
                  <ActionButton
                    label="Cancelar envío"
                    variant="secondary"
                    onPress={handleCancelPendingProposalFromCard}
                  />
                </View>
              </View>
            ) : null}

            {/* LIVE DECISION OVERLAY 2: Goal Creation / Update Confirmation Card */}
            {latestEmbedded?.kind === "goal_draft_preview" ||
            latestEmbedded?.kind === "goal_update_preview" ? (
              <View style={styles.goalCardWrap}>
                <GoalDraftCard
                  draft={latestEmbedded.draft}
                  applied={latestEmbedded.applied}
                  previousTargetCents={
                    latestEmbedded.kind === "goal_update_preview"
                      ? latestEmbedded.previousTargetCents
                      : undefined
                  }
                  previousDeadlineMonths={
                    latestEmbedded.kind === "goal_update_preview"
                      ? latestEmbedded.previousDeadlineMonths
                      : undefined
                  }
                  onConfirm={() => {
                    void handleConfirmGoalInVoice(latestEmbedded.draft);
                  }}
                  onOpenGoal={() => {
                    interruptEverything();
                    onClose();
                    onOpenGoalWorkspace();
                  }}
                />
              </View>
            ) : null}

            {/* LIVE VISUAL PEEK: Offer found while chatting */}
            {latestEmbedded?.kind === "offer_preview" ? (
              <View
                style={[
                  styles.decisionCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <AppText role="rowTitle">
                  {latestEmbedded.title ?? "Oferta verificada"}
                </AppText>
                <AppText role="rowMetadata" tone="muted">
                  {latestEmbedded.subtitle}
                </AppText>
              </View>
            ) : null}
          </ScrollView>

          {/* Bottom Controls: Mic · Hang up · Settings (call-like, minimal) */}
          <View style={styles.callControls}>
            <View style={styles.callControlItem}>
              <Pressable
                onPress={handleMicToggle}
                accessibilityRole="button"
                accessibilityLabel={muted ? "Activar micrófono" : "Silenciar micrófono"}
                style={[
                  styles.callBtn,
                  {
                    backgroundColor: muted ? colors.raised : colors.surface,
                    borderColor: muted ? colors.cardBorder : colors.iconPositiveFg,
                  },
                ]}
              >
                <AppIcon name="mic" size={22} color={muted ? colors.meta : colors.text} />
              </Pressable>
              <AppText role="rowMetadata" tone="muted">
                {muted ? "Activar" : "Silenciar"}
              </AppText>
            </View>

            <View style={styles.callControlItem}>
              <Pressable
                onPress={() => {
                  interruptEverything();
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel="Colgar llamada"
                style={[styles.callBtn, styles.callBtnHangup]}
              >
                <AppIcon name="close" size={24} color="#FFFFFF" />
              </Pressable>
              <AppText role="rowMetadata" tone="muted">
                Colgar
              </AppText>
            </View>

            <View style={styles.callControlItem}>
              <Pressable
                onPress={() => setSettingsOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel="Ajustes de voz"
                style={[
                  styles.callBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                <AppIcon name="settings" size={20} color={colors.text} />
              </Pressable>
              <AppText role="rowMetadata" tone="muted">
                Ajustes
              </AppText>
            </View>
          </View>
        </View>

        {/* Overlaid 2FA Authorization Sheet right inside the live voice session */}
        <ContributionSheet
          visible={authModalOpen}
          onClose={() => {
            setAuthModalOpen(false);
            if (
              state.activeProposal?.status === "pendingApproval" &&
              listenModeRef.current === "hands_free"
            ) {
              setVoiceState("awaiting_decision");
            }
          }}
          state={state}
          dispatch={dispatch}
          onOpenGoal={() => {
            setAuthModalOpen(false);
            interruptEverything();
            onClose();
            onOpenGoalWorkspace();
          }}
          onOpenHistory={() => {
            setAuthModalOpen(false);
            interruptEverything();
            onClose();
            onOpenMovements();
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: spacing.s4,
  },
  constrained: {
    flex: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    justifyContent: "space-between",
    gap: spacing.s4,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  closeBtn: {
    width: metrics.minTouchTarget,
    height: metrics.minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
  },
  settingsCard: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s3,
    gap: spacing.s3,
  },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: metrics.minTouchTarget,
    gap: spacing.s2,
  },
  callControls: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-evenly",
    paddingTop: spacing.s3,
  },
  callControlItem: {
    alignItems: "center",
    gap: spacing.s1,
  },
  callBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  callBtnHangup: {
    backgroundColor: "#DC2626",
    borderColor: "#DC2626",
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  dossierStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radii.card,
    borderWidth: 1,
    paddingVertical: spacing.s2,
    paddingHorizontal: spacing.s3,
  },
  dossierItem: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  dossierDivider: {
    width: 1,
    height: 26,
  },
  centerScroll: {
    flex: 1,
  },
  centerContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.s5,
    paddingHorizontal: spacing.s3,
    gap: spacing.s4,
  },
  orbOuter: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  orbInner: {
    width: 86,
    height: 86,
    borderRadius: 43,
    alignItems: "center",
    justifyContent: "center",
  },
  stateLabel: {
    textAlign: "center",
    letterSpacing: 0.6,
    paddingHorizontal: spacing.s3,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignSelf: "center",
  },
  agentCaption: {
    textAlign: "left",
    lineHeight: 23,
  },
  captionCard: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s3,
  },
  orbRing: {
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  userBubble: {
    paddingHorizontal: spacing.s3,
    paddingVertical: spacing.s2,
    borderRadius: radii.cta,
    borderWidth: 1,
    maxWidth: "92%",
  },
  decisionCard: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderRadius: radii.card,
    borderWidth: 1.5,
    padding: spacing.s4,
    gap: spacing.s3,
  },
  decisionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
  },
  decisionActions: {
    gap: spacing.s2,
    paddingTop: spacing.s1,
  },
  goalCardWrap: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  bottomControls: {
    gap: spacing.s3,
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s3,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
    minHeight: metrics.minTouchTarget,
    width: "100%",
  },
});
