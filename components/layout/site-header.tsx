"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AccountMenu } from "./account-menu"
import { ThemeToggle } from "./theme-toggle"

export function SiteHeader() {
  const pathname = usePathname()

  return (
    <header className="wrap flex h-20 items-center gap-4 sm:gap-8">
      <a
        href="#main"
        className="sr-only rounded-lg bg-card px-3 py-2 focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50"
      >
        Skip to content
      </a>
      <Link
        href="/"
        className="flex items-center gap-2.5"
        aria-current={pathname === "/" ? "page" : undefined}
      >
        <Image src="/logo-64.webp" alt="" width={40} height={40} className="h-10 w-10" priority />
        <span className="display text-xl font-extrabold max-[380px]:text-lg max-[359px]:sr-only">
          amer.lol
        </span>
      </Link>
      <nav aria-label="Main">
        <Link
          href="/about"
          aria-current={pathname.startsWith("/about") ? "page" : undefined}
          className="font-bold decoration-[3px] underline-offset-8 hover:underline aria-[current=page]:underline"
        >
          About
        </Link>
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
        <ThemeToggle />
        <AccountMenu />
      </div>
    </header>
  )
}
