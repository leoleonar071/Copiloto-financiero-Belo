import React, { useMemo, useRef } from "react";
import { PanResponder, View } from "react-native";

interface SwipeTabViewProps<T extends string> {
  tabs: T[];
  activeTab: T;
  onChangeTab: (next: T) => void;
  disabled?: boolean;
  children: React.ReactNode;
}

/**
 * Contextual horizontal swipe wrapper for segmented panels (DS V6 §6.3):
 * - Horizontal threshold >= 60dp and horizontal dominance >= 1.5x vertical.
 * - Non-circular (does not wrap from last to first).
 * - Disabled when a sheet/modal is open.
 */
export function SwipeTabView<T extends string>({
  tabs,
  activeTab,
  onChangeTab,
  disabled = false,
  children,
}: SwipeTabViewProps<T>) {
  const latestRef = useRef({ tabs, activeTab, onChangeTab, disabled });
  latestRef.current = { tabs, activeTab, onChangeTab, disabled };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => {
          if (latestRef.current.disabled) return false;
          const absDx = Math.abs(gesture.dx);
          const absDy = Math.abs(gesture.dy);
          return absDx > 24 && absDx > absDy * 1.5;
        },
        onPanResponderRelease: (_, gesture) => {
          if (latestRef.current.disabled) return;
          const absDx = Math.abs(gesture.dx);
          const absDy = Math.abs(gesture.dy);
          if (absDx < 60 || absDx <= absDy * 1.5) return;

          const { tabs: list, activeTab: current, onChangeTab: setTab } =
            latestRef.current;
          const idx = list.indexOf(current);
          if (idx === -1) return;

          if (gesture.dx < 0 && idx < list.length - 1) {
            setTab(list[idx + 1]);
          } else if (gesture.dx > 0 && idx > 0) {
            setTab(list[idx - 1]);
          }
        },
      }),
    []
  );

  return (
    <View {...panResponder.panHandlers} style={{ flex: 1 }}>
      {children}
    </View>
  );
}
