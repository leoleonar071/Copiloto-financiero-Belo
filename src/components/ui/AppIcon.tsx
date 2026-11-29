import React from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { metrics } from "@/src/theme/tokens";

export type AppIconName =
  | "home"
  | "movements"
  | "goals"
  | "agent"
  | "bell"
  | "clock"
  | "tag"
  | "laptop"
  | "repeat"
  | "shieldAlert"
  | "wifi"
  | "lock"
  | "close"
  | "chevronRight"
  | "info"
  | "check"
  | "arrowLeft"
  | "send"
  | "layoutGrid"
  | "flag"
  | "waypoints"
  | "settings"
  | "zap"
  | "droplet"
  | "flame"
  | "heartPulse"
  | "shieldCheck"
  | "shoppingBag"
  | "utensils"
  | "car"
  | "bookOpen"
  | "dollarSign"
  | "trendingUp"
  | "receipt"
  | "circleX"
  | "arrowLeftRight"
  | "mic"
  | "volume";

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  filled?: boolean;
}

/**
 * Single consistent editorial stroke SVG icon family matching V6 reference.
 */
export function AppIcon({
  name,
  size = metrics.iconSvgSize,
  color,
  strokeWidth = metrics.iconStrokeWidth,
  filled = false,
}: AppIconProps) {
  const commonProps = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none" as const,
  };

  switch (name) {
    case "home":
      return (
        <Svg {...commonProps}>
          <Path
            d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={filled ? color : "none"}
          />
          {!filled && (
            <Path
              d="M9 21v-7h6v7"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </Svg>
      );

    case "movements":
      return (
        <Svg {...commonProps}>
          <Path
            d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "goals":
      return (
        <Svg {...commonProps}>
          <Circle
            cx={12}
            cy={12}
            r={9}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Circle
            cx={12}
            cy={12}
            r={5}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Circle
            cx={12}
            cy={12}
            r={1.25}
            fill={color}
            stroke={color}
            strokeWidth={1}
          />
        </Svg>
      );

    case "agent":
      return (
        <Svg {...commonProps}>
          <Path
            d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={filled ? color : "none"}
          />
          <Path
            d="M19 16v3m1.5-1.5h-3M5 4v2m1-1H4"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case "bell":
      return (
        <Svg {...commonProps}>
          <Path
            d="M6 9a6 6 0 0 1 12 0c0 4 2 6 2 6H4s2-2 2-6m8 10a2 2 0 0 1-4 0"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "clock":
      return (
        <Svg {...commonProps}>
          <Circle
            cx={12}
            cy={12}
            r={9}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M12 7v5l3 2"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "tag":
      return (
        <Svg {...commonProps}>
          <Path
            d="M3 4h8l10 10-7 7L4 11Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={8} cy={8} r={1} fill={color} />
        </Svg>
      );

    case "laptop":
      return (
        <Svg {...commonProps}>
          <Rect
            x={5}
            y={4}
            width={14}
            height={12}
            rx={1.5}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="m5 16-2 4h18l-2-4"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "repeat":
      return (
        <Svg {...commonProps}>
          <Path
            d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "shieldAlert":
      return (
        <Svg {...commonProps}>
          <Path
            d="M12 3 4 6v6c0 4.5 4 7.5 8 9 4-1.5 8-4.5 8-9V6Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M12 8v5m0 3h.01"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "wifi":
      return (
        <Svg {...commonProps}>
          <Path
            d="M3 9a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0m-9 3a4 4 0 0 1 6 0m-3 4h.01"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "lock":
      return (
        <Svg {...commonProps}>
          <Rect
            x={5}
            y={10}
            width={14}
            height={11}
            rx={2}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M8 10V7a4 4 0 0 1 8 0v3"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case "close":
      return (
        <Svg {...commonProps}>
          <Path
            d="M6 6l12 12M18 6 6 18"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case "chevronRight":
      return (
        <Svg {...commonProps}>
          <Path
            d="m9 6 6 6-6 6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "info":
      return (
        <Svg {...commonProps}>
          <Circle
            cx={12}
            cy={12}
            r={9}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M12 8h.01M12 11v5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case "check":
      return (
        <Svg {...commonProps}>
          <Path
            d="m5 12 4.5 4.5L19 7"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "arrowLeft":
      return (
        <Svg {...commonProps}>
          <Path
            d="M19 12H5m6-6-6 6 6 6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "send":
      return (
        <Svg {...commonProps}>
          <Path
            d="M22 2 11 13M22 2l-7 20-4-9-9-4Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "layoutGrid":
      return (
        <Svg {...commonProps}>
          <Rect
            x={3}
            y={3}
            width={7}
            height={7}
            rx={1.5}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect
            x={14}
            y={3}
            width={7}
            height={7}
            rx={1.5}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect
            x={14}
            y={14}
            width={7}
            height={7}
            rx={1.5}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect
            x={3}
            y={14}
            width={7}
            height={7}
            rx={1.5}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "flag":
      return (
        <Svg {...commonProps}>
          <Path
            d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M4 22v-7"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "waypoints":
      return (
        <Svg {...commonProps}>
          <Circle
            cx={12}
            cy={4.5}
            r={2.5}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="m10.2 6.3-3.9 3.9"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Circle
            cx={4.5}
            cy={12}
            r={2.5}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M7 12h10"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Circle
            cx={19.5}
            cy={12}
            r={2.5}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="m13.8 17.7 3.9-3.9"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Circle
            cx={12}
            cy={19.5}
            r={2.5}
            stroke={color}
            strokeWidth={strokeWidth}
          />
        </Svg>
      );

    case "settings":
      return (
        <Svg {...commonProps}>
          <Circle
            cx={12}
            cy={12}
            r={3}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "zap":
      return (
        <Svg {...commonProps}>
          <Path
            d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "droplet":
      return (
        <Svg {...commonProps}>
          <Path
            d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "flame":
      return (
        <Svg {...commonProps}>
          <Path
            d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "heartPulse":
      return (
        <Svg {...commonProps}>
          <Path
            d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "shieldCheck":
      return (
        <Svg {...commonProps}>
          <Path
            d="M12 3 4 6v6c0 4.5 4 7.5 8 9 4-1.5 8-4.5 8-9V6Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="m9 12 2 2 4-4"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "shoppingBag":
      return (
        <Svg {...commonProps}>
          <Path
            d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M3 6h18M16 10a4 4 0 0 1-8 0"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "utensils":
      return (
        <Svg {...commonProps}>
          <Path
            d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "car":
      return (
        <Svg {...commonProps}>
          <Path
            d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={7} cy={17} r={2} stroke={color} strokeWidth={strokeWidth} />
          <Path d="M9 17h6" stroke={color} strokeWidth={strokeWidth} />
          <Circle cx={17} cy={17} r={2} stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );

    case "bookOpen":
      return (
        <Svg {...commonProps}>
          <Path
            d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "dollarSign":
      return (
        <Svg {...commonProps}>
          <Path
            d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "trendingUp":
      return (
        <Svg {...commonProps}>
          <Path
            d="m22 7-8.5 8.5-5-5L2 17"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M16 7h6v6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "receipt":
      return (
        <Svg {...commonProps}>
          <Path
            d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v.5M12 6v.5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "circleX":
      return (
        <Svg {...commonProps}>
          <Circle
            cx={12}
            cy={12}
            r={10}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="m15 9-6 6M9 9l6 6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "arrowLeftRight":
      return (
        <Svg {...commonProps}>
          <Path
            d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "mic":
      return (
        <Svg {...commonProps}>
          <Rect
            x={9}
            y={2}
            width={6}
            height={11}
            rx={3}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M5 10a7 7 0 0 0 14 0M12 17v4m-4 0h8"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case "volume":
      return (
        <Svg {...commonProps}>
          <Path
            d="M11 5 6 9H2v6h4l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
  }
}
