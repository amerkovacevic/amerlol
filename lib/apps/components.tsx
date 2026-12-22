"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { MotionConfig } from "framer-motion"
import { Loader2 } from "lucide-react"
import { AppShellLayout } from "@/components/apps/app-shell-layout"
import { AppSettingsPanel } from "@/components/apps/app-settings-panel"
import { AppSettingsProvider } from "@/components/apps/settings-provider"
import { getAppById, type AppId } from "./registry"

export function AppLoading() {
  return (
    <p role="status" className="flex items-center justify-center gap-3 p-12 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      Loading app…
    </p>
  )
}

// Each app is its own chunk, so a route only downloads the app it renders.
const lazy = (load: () => Promise<React.ComponentType>) => dynamic(load, { loading: AppLoading })

// Every app must be registered here; a missing entry fails type checking.
const APP_COMPONENTS: Record<AppId, React.ComponentType> = {
  "next-watch": lazy(() =>
    import("@/components/apps/next-watch/next-watch-main").then((m) => m.NextWatchMain)
  ),
  "secret-santa": lazy(() =>
    import("@/components/apps/secret-santa/secret-santa-main").then((m) => m.SecretSantaMain)
  ),
  "whos-in": lazy(() => import("@/components/apps/whos-in/whos-in-main").then((m) => m.WhosInMain)),
  lmgtfy: lazy(() => import("@/components/apps/lmgtfy/lmgtfy-main").then((m) => m.LMGTFYMain)),
}

/** Renders a hub app inside the shared shell and its settings provider. */
export function HubApp({ appId }: { appId: AppId }) {
  const app = getAppById(appId)
  if (!app) return null
  const Main = APP_COMPONENTS[app.appId]

  return (
    <MotionConfig reducedMotion="user">
      <AppSettingsProvider appId={app.appId}>
        <AppShellLayout app={app} settingsContent={<AppSettingsPanel />}>
          <Main />
        </AppShellLayout>
      </AppSettingsProvider>
    </MotionConfig>
  )
}
