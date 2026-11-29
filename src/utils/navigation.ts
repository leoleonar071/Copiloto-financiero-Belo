import { type Href, useRouter } from "expo-router";

type AppRouter = ReturnType<typeof useRouter>;

/**
 * Navigates back when stack history exists; otherwise replaces with a canonical fallback
 * so back buttons never become dead controls after web reloads or deep links.
 */
export function goBackOrFallback(
  router: AppRouter,
  fallback: Href = "/(tabs)"
): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}
