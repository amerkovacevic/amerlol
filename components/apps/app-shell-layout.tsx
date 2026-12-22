import * as React from "react"
import Link from "next/link"
import { SignInReminder } from "@/components/auth/sign-in-reminder"
import { AppArt } from "@/components/tiles/app-art"
import { TILE_COLORS } from "@/components/tiles/app-tile"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { AppEntry } from "@/lib/apps/registry"
import { cn } from "@/lib/utils"

interface AppShellLayoutProps {
  app: AppEntry
  children: React.ReactNode
  settingsContent: React.ReactNode
}

/**
 * Every app page: the app's own tile up top, then the app and its settings. An app showing something people
 * opened from a shared link marks it `data-invite` to get the page to itself; it then renders its own h1.
 */
export function AppShellLayout({ app, children, settingsContent }: AppShellLayoutProps) {
  return (
    <main id="main" className="group/shell wrap pb-12 pt-2">
      <div
        className={cn(
          "relative overflow-hidden rounded-[2rem] p-7 group-has-[[data-invite]]/shell:hidden sm:rounded-[2.75rem] sm:p-10 md:pr-[25rem]",
          TILE_COLORS[app.tile]
        )}
      >
        <Link href="/" className="link">
          All my stuff
        </Link>
        <h1 className="mt-6 text-4xl font-black leading-none sm:text-5xl">{app.name}</h1>
        <p className="mt-3 max-w-[30rem] text-lg leading-snug">{app.description}</p>
        <div className="hidden md:block">
          <AppArt appId={app.appId} crop="masthead" />
        </div>
      </div>

      <Tabs defaultValue="app" className="mt-8 group-has-[[data-invite]]/shell:mt-0">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 group-has-[[data-invite]]/shell:hidden">
          <TabsList aria-label={`${app.name} sections`}>
            <TabsTrigger value="app">App</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <SignInReminder />
        </div>
        {/* Force-mounted so in-progress input survives visiting Settings. */}
        <TabsContent value="app" forceMount className="mt-6 data-[state=inactive]:hidden">
          {children}
        </TabsContent>
        <TabsContent value="settings" className="mt-6">
          {settingsContent}
        </TabsContent>
      </Tabs>
    </main>
  )
}
