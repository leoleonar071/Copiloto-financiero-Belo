import React, { useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { TYPOGRAPHY } from "@/src/theme/typography";
import { ActionButton } from "../ui/ActionButton";
import { AppIcon } from "../ui/AppIcon";
import { AppText } from "../ui/AppText";

interface AgentComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: (overrideText?: string) => void;
  placeholder?: string;
  quickPrompts?: string[];
  disabled?: boolean;
  contextLabel?: string;
  onClearContext?: () => void;
  onFallbackAudioBlob?: (audioBase64: string, mimeType: string) => Promise<string | null>;
  onOpenVoiceMode?: () => void;
}

/**
 * Shared Editorial V6 multimodal composer used by Agente and Smart Goal Workspace.
 * - Prioritizes TextInput width for 320-430dp screens.
 * - Microphone performs safe dictation into the editable field (never auto-executes blindly).
 */
export function AgentComposer({
  value,
  onChangeText,
  onSend,
  placeholder = "Pregunta o prepara una operación…",
  quickPrompts,
  disabled = false,
  contextLabel,
  onClearContext,
  onFallbackAudioBlob,
  onOpenVoiceMode,
}: AgentComposerProps) {
  const { colors } = useThemeTokens();
  const [isDictating, setIsDictating] = useState(false);
  const [dictationHint, setDictationHint] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const baseTextRef = useRef<string>("");

  const hasText = value.trim().length > 0;

  const handleToggleDictation = async () => {
    if (disabled) return;
    setDictationHint(null);

    if (isDictating && stopRef.current) {
      stopRef.current();
      return;
    }

    if (Platform.OS !== "web" || typeof window === "undefined") {
      setDictationHint("Usa el micrófono de tu teclado móvil para dictar y revisar antes de enviar.");
      return;
    }

    const win = window as unknown as Record<string, unknown>;
    const SpeechRecCtor = (win.SpeechRecognition ||
      win.webkitSpeechRecognition) as
      | (new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult:
            | ((ev: {
                results: ArrayLike<ArrayLike<{ transcript: string }>>;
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
        rec.maxAlternatives = 1;
        baseTextRef.current = value.trim();

        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim() ?? "";
          if (transcript) {
            const prefix = baseTextRef.current ? `${baseTextRef.current} ` : "";
            onChangeText(`${prefix}${transcript}`);
          }
        };
        rec.onerror = () => {
          setIsDictating(false);
          stopRef.current = null;
          setDictationHint("No pudimos acceder al micrófono. Revisa los permisos del navegador.");
        };
        rec.onend = () => {
          setIsDictating(false);
          stopRef.current = null;
        };
        stopRef.current = () => rec.stop();
        setIsDictating(true);
        rec.start();
        return;
      } catch {
        setIsDictating(false);
      }
    }

    if (
      onFallbackAudioBlob &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        const mimeType = MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/ogg";
        const recorder = new MediaRecorder(stream, { mimeType });
        const chunks: BlobPart[] = [];
        baseTextRef.current = value.trim();

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setIsDictating(false);
          stopRef.current = null;
          setDictationHint("Transcribiendo audio…");
          try {
            const blob = new Blob(chunks, { type: mimeType });
            const buf = await blob.arrayBuffer();
            const u8 = new Uint8Array(buf);
            let bin = "";
            for (let i = 0; i < u8.length; i++) {
              bin += String.fromCharCode(u8[i]);
            }
            const transcribed = await onFallbackAudioBlob(btoa(bin), mimeType);
            setDictationHint(null);
            if (transcribed) {
              const prefix = baseTextRef.current ? `${baseTextRef.current} ` : "";
              onChangeText(`${prefix}${transcribed}`);
            }
          } catch {
            setDictationHint("No se pudo transcribir el audio.");
          }
        };
        stopRef.current = () => recorder.stop();
        setIsDictating(true);
        recorder.start();
      } catch {
        setIsDictating(false);
        setDictationHint("Permiso de micrófono denegado.");
      }
    } else {
      setDictationHint("Dictado no soportado en este navegador.");
    }
  };

  return (
    <View
      style={[
        styles.composerArea,
        {
          backgroundColor: colors.canvas,
          borderTopColor: colors.line,
        },
      ]}
    >
      {contextLabel ? (
        <View style={styles.contextRow}>
          <AppText role="rowMetadata" tone="positive" numberOfLines={1} style={{ flex: 1 }}>
            {contextLabel}
          </AppText>
          {onClearContext ? (
            <Pressable
              onPress={onClearContext}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Quitar contexto activo"
            >
              <AppIcon name="close" size={14} color={colors.meta} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {isDictating ? (
        <AppText role="rowMetadata" tone="positive">
          Escuchando dictado… toca el micrófono para terminar y revisar el texto.
        </AppText>
      ) : dictationHint ? (
        <AppText role="rowMetadata" tone="muted">
          {dictationHint}
        </AppText>
      ) : null}

      {quickPrompts && quickPrompts.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickRow}
        >
          {quickPrompts.map((q) => (
            <ActionButton
              key={q}
              label={q}
              variant="compact"
              disabled={disabled}
              onPress={() => onSend(q)}
            />
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={(txt) => {
            if (dictationHint) setDictationHint(null);
            onChangeText(txt);
          }}
          placeholder={isDictating ? "Dictando texto…" : placeholder}
          placeholderTextColor={colors.meta}
          accessibilityLabel="Mensaje para el agente"
          returnKeyType="send"
          editable={!disabled}
          onSubmitEditing={() => {
            if (hasText && !disabled) onSend();
          }}
          style={[
            styles.input,
            TYPOGRAPHY.kvLabel,
            {
              color: colors.text,
              backgroundColor: colors.surface,
              borderColor: isDictating ? colors.iconPositiveFg : colors.cardBorder,
            },
          ]}
        />

        <Pressable
          onPress={() => {
            void handleToggleDictation();
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={
            isDictating ? "Detener dictado" : "Dictar mensaje por voz"
          }
          style={({ pressed }) => [
            styles.iconBtn,
            {
              backgroundColor: isDictating
                ? colors.iconPositiveBg
                : colors.buttonSecondaryBg,
              borderColor: isDictating
                ? colors.textPositive
                : colors.buttonBorder,
            },
            pressed && !disabled && { opacity: 0.8 },
          ]}
        >
          <AppIcon
            name="mic"
            size={18}
            color={isDictating ? colors.textPositive : colors.text}
          />
        </Pressable>

        {!hasText && onOpenVoiceMode ? (
          <Pressable
            onPress={onOpenVoiceMode}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Abrir modo conversacional por voz en vivo"
            style={({ pressed }) => [
              styles.voiceModePill,
              {
                backgroundColor: colors.iconPositiveBg,
                borderColor: colors.textPositive,
              },
              pressed && !disabled && { opacity: 0.85 },
            ]}
          >
            <AppIcon name="volume" size={16} color={colors.textPositive} />
            <AppText role="compactButton" tone="positive">
              Voz
            </AppText>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => {
              if (hasText && !disabled) onSend();
            }}
            disabled={!hasText || disabled}
            accessibilityRole="button"
            accessibilityLabel="Enviar mensaje"
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor:
                  hasText && !disabled
                    ? colors.primaryBg
                    : colors.buttonSecondaryBg,
                borderColor:
                  hasText && !disabled ? colors.primaryBg : colors.buttonBorder,
              },
              pressed && hasText && !disabled && { opacity: 0.85 },
            ]}
          >
            <AppIcon
              name="send"
              size={18}
              color={hasText && !disabled ? colors.primaryFg : colors.meta}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  composerArea: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.s5,
    paddingTop: spacing.s2,
    paddingBottom: spacing.s3,
    gap: spacing.s2,
  },
  contextRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.s2,
    paddingVertical: 2,
  },
  quickRow: {
    gap: spacing.s2,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: metrics.ctaHeight,
    borderRadius: radii.cta,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 10,
  },
  iconBtn: {
    width: metrics.minTouchTarget,
    height: metrics.ctaHeight,
    borderRadius: radii.cta,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  voiceModePill: {
    height: metrics.ctaHeight,
    paddingHorizontal: spacing.s3,
    borderRadius: radii.cta,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    flexShrink: 0,
  },
});
