import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { APP_REGISTRY, getAppById } from "@/lib/apps/registry"
import { HubApp } from "@/lib/apps/components"

type Params = Promise<{ appId: string }>

// Static export: every app route is generated at build time and nothing else exists.
export const dynamicParams = false

export function generateStaticParams() {
  return APP_REGISTRY.map(({ appId }) => ({ appId }))
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const app = getAppById((await params).appId)
  if (!app) return {}

  // Shared LMGTFY links should not reveal the joke in their preview.
  const isLmgtfy = app.appId === "lmgtfy"
  // Who's In links mostly land in group chats, so their preview asks the question.
  const isWhosIn = app.appId === "whos-in"
  const shareTitle = isLmgtfy ? "Hmm, I wonder..." : isWhosIn ? "You in?" : `${app.name} | amer.lol`
  const description = isLmgtfy
    ? "Let me Google that for you!"
    : isWhosIn
      ? "Tap to say you're in or out. No account needed."
      : app.description

  return {
    title: isLmgtfy ? shareTitle : app.name,
    description,
    openGraph: { title: shareTitle, description, type: "website" },
    twitter: { card: "summary", title: shareTitle, description },
  }
}

export default async function AppPage({ params }: { params: Params }) {
  const app = getAppById((await params).appId)
  if (!app) notFound()
  return <HubApp appId={app.appId} />
}
