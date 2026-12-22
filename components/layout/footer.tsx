"use client"

import { usePathname } from "next/navigation"
import { ColorPicker } from "@/components/tiles/color-picker"

const LINKS = [
  { href: "https://github.com/amerkovacevic", label: "GitHub" },
  { href: "https://www.linkedin.com/in/amerkovacevic/", label: "LinkedIn" },
  { href: "https://x.com/AmerKovacevic17", label: "X" },
]

export function Footer() {
  // The home page already has the big color picker.
  const home = usePathname() === "/"

  return (
    <footer className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-5 py-10">
      <p>
        Made by Amer. Find me on{" "}
        {LINKS.map((link, index) => (
          <span key={link.href}>
            {index > 0 && (index === LINKS.length - 1 ? " or " : ", ")}
            <a href={link.href} target="_blank" rel="noopener noreferrer" className="link">
              {link.label}
            </a>
          </span>
        ))}
        .
      </p>
      {!home && <ColorPicker size="small" />}
    </footer>
  )
}
