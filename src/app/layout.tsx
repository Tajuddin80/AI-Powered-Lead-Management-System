import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { themeInitScript } from "@/components/theme";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "AI Lead Management", template: "%s · AI Lead Management" },
  description:
    "Manage sales leads and get AI-generated scoring (Hot, Warm, Cold), summaries and next actions.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the inline script may add data-theme="light"
    // before React hydrates; that difference is intentional.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <header className="border-b border-border">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              <span className="text-accent-text">AI</span> Lead Management
            </Link>
            <nav className="flex items-center gap-2 sm:gap-3" aria-label="Main">
              <Link
                href="/leads/new"
                className="inline-flex h-9 items-center rounded-md bg-accent px-3 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover sm:px-4"
              >
                + New lead
              </Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
        <footer className="border-t border-border">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 text-xs text-muted sm:px-6">
            <span>AI Lead Management</span>
            {/* Plain <a>: route handlers aren't client-side routes. */}
            <a href="/api/health" className="hover:text-accent-text">
              API health
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
