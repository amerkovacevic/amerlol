import type { Metadata } from "next"
import { Anybody, Atkinson_Hyperlegible_Next } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/components/auth/auth-provider"
import { AccentColorProvider } from "@/components/accent-color-provider"
import { ProfileProvider } from "@/components/auth/profile-provider"
import { UsernameOnboarding } from "@/components/auth/username-onboarding"
import { Toaster } from "sonner"
import { ACCENT_BOOTSTRAP_SCRIPT } from "@/lib/theme-colors"

const display = Anybody({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-display",
  display: "swap",
})

const body = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  // Next has no fallback metrics for this font and warns when asked to use them.
  adjustFontFallback: false,
  display: "swap",
})

export const metadata: Metadata = {
  title: { default: "amer.lol", template: "%s | amer.lol" },
  description:
    "Small things Amer built: a movie night wheel, a Secret Santa drawer, a list for who's in, and a way to google it for them.",
  icons: {
    icon: "/favicon.png",
    apple: "/apple-touch-icon.png",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ACCENT_BOOTSTRAP_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <AuthProvider>
            <ProfileProvider>
              <AccentColorProvider>
                {children}
                <UsernameOnboarding />
                <Toaster
                  position="bottom-right"
                  toastOptions={{
                    style: {
                      background: "hsl(var(--deep))",
                      color: "hsl(var(--deep-foreground))",
                      border: "none",
                      borderRadius: "0.75rem",
                      font: "inherit",
                    },
                  }}
                />
              </AccentColorProvider>
            </ProfileProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
