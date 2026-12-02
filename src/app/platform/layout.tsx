export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-muted/40 px-4 py-6 md:px-9 md:py-8">{children}</main>;
}
