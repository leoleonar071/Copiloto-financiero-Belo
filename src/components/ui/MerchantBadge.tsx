import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { MerchantBrand } from "@/src/demo/merchants";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics } from "@/src/theme/tokens";

export type { MerchantBrand };

interface MerchantBadgeProps {
  brand: MerchantBrand;
  accessibilityLabel?: string;
}

/**
 * 36x36 dp circular brand badge for curated merchants and subscriptions.
 * System concepts and unknown merchants fall back to monochrome IconCircle.
 */
export function MerchantBadge({
  brand,
  accessibilityLabel,
}: MerchantBadgeProps) {
  const { mode } = useThemeTokens();

  const borderStyle =
    mode === "dark"
      ? { borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }
      : { borderWidth: 1, borderColor: "rgba(0,0,0,0.06)" };

  switch (brand) {
    case "netflix":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#111113" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Netflix"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M6 3h3.6l4.8 13.5V3H18v18h-3.5L9.6 7.5V21H6V3Z"
              fill="#E50914"
            />
          </Svg>
        </View>
      );

    case "figma":
      return (
        <View
          style={[
            styles.circle,
            { backgroundColor: mode === "dark" ? "#1E1E24" : "#FFFFFF" },
            borderStyle,
          ]}
          accessibilityLabel={accessibilityLabel ?? "Figma"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M8.5 2h3.5v6.5H8.5a3.25 3.25 0 0 1 0-6.5Z"
              fill="#F24E1E"
            />
            <Path
              d="M12 2h3.5a3.25 3.25 0 0 1 0 6.5H12V2Z"
              fill="#FF7262"
            />
            <Path
              d="M8.5 8.5H12V15H8.5a3.25 3.25 0 0 1 0-6.5Z"
              fill="#A259FF"
            />
            <Path
              d="M15.5 8.5a3.25 3.25 0 1 1 0 6.5 3.25 3.25 0 0 1 0-6.5Z"
              fill="#1ABCFE"
            />
            <Path
              d="M8.5 15H12v3.25a3.25 3.25 0 1 1-3.5-3.25Z"
              fill="#0ACF83"
            />
          </Svg>
        </View>
      );

    case "spotify":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#1DB954" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Spotify"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M6.5 9.5c3.5-1 7.8-.8 11 .7M7.3 12.8c2.9-.8 6.4-.6 9 .6M8.2 15.8c2.2-.5 4.9-.4 7 .5"
              stroke="#FFFFFF"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </Svg>
        </View>
      );

    case "lenovo":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#E2231A" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Lenovo"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Text
            style={{
              color: "#FFFFFF",
              fontSize: 8.5,
              fontWeight: "800",
              letterSpacing: -0.35,
            }}
            numberOfLines={1}
          >
            lenovo
          </Text>
        </View>
      );

    case "apple":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#111113" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Apple"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
            <Path
              d="M16.37 12.7c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.34-.14-2.64.8-3.32.8-.69 0-1.74-.78-2.87-.76-1.46.02-2.82.86-3.57 2.17-1.54 2.66-.39 6.59 1.09 8.74.73 1.05 1.59 2.22 2.72 2.18 1.1-.04 1.52-.7 2.85-.7 1.32 0 1.71.7 2.86.67 1.19-.02 1.93-1.06 2.64-2.12.85-1.22 1.19-2.41 1.21-2.47-.03-.01-2.3-.88-2.31-3.47ZM14.2 6.26c.6-.73 1.01-1.74.9-2.76-.87.04-1.94.58-2.56 1.31-.55.64-1.04 1.67-.91 2.66.97.08 1.97-.49 2.57-1.21Z"
              fill="#FFFFFF"
            />
          </Svg>
        </View>
      );

    case "uber":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#111113" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Uber"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0"
              stroke="#FFFFFF"
              strokeWidth={1.6}
            />
            <Path
              d="M9 10a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zm-6 2h6"
              stroke="#FFFFFF"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      );

    case "amazon":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#111113" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Amazon"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 1024 1024" fill="none">
            <Path
              d="M825 768.9c-3.3-.9-7.3-.4-11.9 1.3c-61.6 28.2-121.5 48.3-179.7 60.2C507.7 856 385.2 842.6 266 790.3c-33.1-14.6-79.1-39.2-138-74a9.36 9.36 0 0 0-5.3-2c-2-.1-3.7.1-5.3.9c-1.6.8-2.8 1.8-3.7 3.1c-.9 1.3-1.1 3.1-.4 5.4c.6 2.2 2.1 4.7 4.6 7.4c10.4 12.2 23.3 25.2 38.6 39s35.6 29.4 60.9 46.8c25.3 17.4 51.8 32.9 79.3 46.4c27.6 13.5 59.6 24.9 96.1 34.1s73 13.8 109.4 13.8c36.2 0 71.4-3.7 105.5-10.9c34.2-7.3 63-15.9 86.5-25.9c23.4-9.9 45-21 64.8-33c19.8-12 34.4-22.2 43.9-30.3c9.5-8.2 16.3-14.6 20.2-19.4c4.6-5.7 6.9-10.6 6.9-14.9c.1-4.5-1.7-7.1-5-7.9z"
              fill="#FF9900"
            />
            <Path
              d="M527.4 348.1c-15.2 1.3-33.5 4.1-55 8.3c-21.5 4.1-41.4 9.3-59.8 15.4s-37.2 14.6-56.3 25.4c-19.2 10.8-35.5 23.2-49 37s-24.5 31.1-33.1 52c-8.6 20.8-12.9 43.7-12.9 68.7c0 27.1 4.7 51.2 14.3 72.5c9.5 21.3 22.2 38 38.2 50.4c15.9 12.4 34 22.1 54 29.2c20 7.1 41.2 10.3 63.2 9.4c22-.9 43.5-4.3 64.4-10.3c20.8-5.9 40.4-15.4 58.6-28.3c18.2-12.9 33.1-28.2 44.8-45.7c4.3 6.6 8.1 11.5 11.5 14.7l8.7 8.9c5.8 5.9 14.7 14.6 26.7 26.1c11.9 11.5 24.1 22.7 36.3 33.7l104.4-99.9l-6-4.9c-4.3-3.3-9.4-8-15.2-14.3c-5.8-6.2-11.6-13.1-17.2-20.5c-5.7-7.4-10.6-16.1-14.7-25.9c-4.1-9.8-6.2-19.3-6.2-28.5V258.7c0-10.1-1.9-21-5.7-32.8c-3.9-11.7-10.7-24.5-20.7-38.3c-10-13.8-22.4-26.2-37.2-37c-14.9-10.8-34.7-20-59.6-27.4c-24.8-7.4-52.6-11.1-83.2-11.1c-31.3 0-60.4 3.7-87.6 10.9c-27.1 7.3-50.3 17-69.7 29.2c-19.3 12.2-35.9 26.3-49.7 42.4c-13.8 16.1-24.1 32.9-30.8 50.4c-6.7 17.5-10.1 35.2-10.1 53.1L408 310c5.5-16.4 12.9-30.6 22-42.8c9.2-12.2 17.9-21 25.8-26.5c8-5.5 16.6-9.9 25.7-13.2c9.2-3.3 15.4-5 18.6-5.4c3.2-.3 5.7-.4 7.6-.4c26.7 0 45.2 7.9 55.6 23.6c6.5 9.5 9.7 23.9 9.7 43.3v56.6c-15.2.6-30.4 1.6-45.6 2.9zM573.1 500c0 16.6-2.2 31.7-6.5 45c-9.2 29.1-26.7 47.4-52.4 54.8c-22.4 6.6-43.7 3.3-63.9-9.8c-21.5-14-32.2-33.8-32.2-59.3c0-19.9 5-36.9 15-51.1c10-14.1 23.3-24.7 40-31.7s33-12 49-14.9c15.9-3 33-4.8 51-5.4V500z"
              fill="#FFFFFF"
            />
          </Svg>
        </View>
      );

    case "airbnb":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#FF5A5F" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Airbnb"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12.001 16.709c-1.013-1.271-1.609-2.386-1.808-3.34c-.197-.769-.12-1.385.218-1.848c.357-.532.89-.791 1.589-.791s1.231.259 1.589.796c.335.458.419 1.075.215 1.848c-.218.974-.813 2.087-1.808 3.341l.005-.006zm7.196.855c-.14.934-.775 1.708-1.65 2.085c-1.687.734-3.359-.437-4.789-2.026c2.365-2.961 2.803-5.268 1.787-6.758c-.596-.855-1.449-1.271-2.544-1.271c-2.206 0-3.419 1.867-2.942 4.034c.276 1.173 1.013 2.506 2.186 3.996c-.735.813-1.432 1.391-2.047 1.748c-.478.258-.934.418-1.37.456c-2.008.299-3.582-1.647-2.867-3.656c.1-.259.297-.734.634-1.471l.019-.039c1.097-2.382 2.43-5.088 3.961-8.09l.039-.1l.435-.836c.338-.616.477-.892 1.014-1.231c.258-.157.576-.235.934-.235c.715 0 1.271.418 1.511.753c.118.18.259.419.436.716l.419.815l.06.119c1.53 3.001 2.863 5.702 3.955 8.089l.02.019l.401.915l.237.573c.183.459.221.915.16 1.393l.001.002z"
              fill="#FFFFFF"
            />
          </Svg>
        </View>
      );

    case "google":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#FFFFFF" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Google"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
            <Path
              d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.3Z"
              fill="#4285F4"
            />
            <Path
              d="M12 22c2.7 0 5-.9 6.7-2.5l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.6C4.6 19.7 8 22 12 22Z"
              fill="#34A853"
            />
            <Path
              d="M6.2 13.7c-.2-.6-.3-1.2-.3-1.7s.1-1.1.3-1.7V7.7H2.9C2.3 9 2 10.5 2 12s.3 3 .9 4.3l3.3-2.6Z"
              fill="#FBBC05"
            />
            <Path
              d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.3 2.9 7.7l3.3 2.6C7 7.8 9.3 6 12 6Z"
              fill="#EA4335"
            />
          </Svg>
        </View>
      );

    case "openai":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#10A37F" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "OpenAI"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 4.5a3.5 3.5 0 0 1 3 1.7l3 1.8a3.5 3.5 0 0 1 1.5 4.4 3.5 3.5 0 0 1-1.5 4.6l-3 1.8a3.5 3.5 0 0 1-6 0l-3-1.8a3.5 3.5 0 0 1-1.5-4.6A3.5 3.5 0 0 1 6 8l3-1.8a3.5 3.5 0 0 1 3-1.7Z"
              stroke="#FFFFFF"
              strokeWidth={1.6}
            />
            <Path
              d="M12 8.2v7.6M8.7 10.1l6.6 3.8M15.3 10.1l-6.6 3.8"
              stroke="#FFFFFF"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          </Svg>
        </View>
      );

    case "notion":
      return (
        <View
          style={[styles.circle, { backgroundColor: "#FFFFFF" }, borderStyle]}
          accessibilityLabel={accessibilityLabel ?? "Notion"}
          accessible={Boolean(accessibilityLabel)}
        >
          <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
            <Rect
              x={4.5}
              y={4.5}
              width={15}
              height={15}
              rx={2}
              stroke="#111113"
              strokeWidth={1.75}
            />
            <Path
              d="M9 15.5v-7l6 7v-7"
              stroke="#111113"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  circle: {
    width: metrics.iconCircleSize,
    height: metrics.iconCircleSize,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
