/** Public site details used for SEO, social previews, robots and the sitemap. */
export const SITE = {
  name: "Collab Board",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai-collab-whiteboard.vercel.app").replace(/\/$/, ""),
  tagline: "Messy brainstorm? One click. Tidy board.",
  description: "Real-time whiteboard for teams and classrooms with live cursors, AI Tidy, Sketch to UI code and AI Brainstorm.",
  accent: "#22d3ee",
  accent2: "#ff2d95",
  background: "#05060f",
  routes: ["/", "/pricing"],
};

/** Legal and contact pages, hosted on Bhargav's site and shared by all his apps. */
export const LEGAL_LINKS = [
  { label: "Privacy", href: "https://bhargavkjani.github.io/BhargavKJani/privacy.html" },
  { label: "Terms", href: "https://bhargavkjani.github.io/BhargavKJani/terms.html" },
  { label: "Refunds", href: "https://bhargavkjani.github.io/BhargavKJani/refund.html" },
  { label: "Contact", href: "https://bhargavkjani.github.io/BhargavKJani/contact.html" },
];
