import localFont from "next/font/local";
import "./fonts.css";
import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import { ToastProvider } from "@/context/ToastContext";
import FloatingWhatsApp from "@/components/FloatingWhatsApp";
import CartDrawer from "@/components/CartDrawer";
import MetaPixel from "@/components/MetaPixel";
import { BRAND } from "@/lib/constants";
import { getQuantityDiscountSettings } from "@/actions/admin/quantityDiscount";
import { getBundleSettings } from "@/actions/bundle";
import Script from "next/script";

// Fonts are committed in ./fonts so builds don't depend on Google Fonts, which
// intermittently returns URLs that make next/font/google crash.
// adjustFontFallback is off so the *Ext fallback (fonts.css) is tried before
// any system font.
const display = localFont({
  src: "./fonts/plus-jakarta-sans-latin.woff2",
  weight: "300 700",
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["DisplayExt"],
});

const body = localFont({
  src: "./fonts/jost-latin.woff2",
  weight: "300 600",
  variable: "--font-body",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["BodyExt"],
});

const serif = localFont({
  src: [
    { path: "./fonts/cormorant-garamond-latin.woff2", weight: "400 700", style: "normal" },
    { path: "./fonts/cormorant-garamond-latin-italic.woff2", weight: "400 700", style: "italic" },
  ],
  variable: "--font-serif",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["SerifExt"],
});

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://sakpack.in";

export const metadata = {
  metadataBase: new URL(baseUrl),
  generator: "Nexa Solutions (https://www.nexa-solutions.in/)",
  title: {
    default: "Sakpack India | Loved By 10,000+ Women | Bras, Panties, Palazzos, Leggings & Cord Sets",
    template: "%s | Sakpack India",
  },
  description:
    "Shop Sakpack India for premium handcrafted women's innerwear, loungewear, soft & breathable bras, panties, palazzos, leggings, and luxury cord sets. Featherlight fit, 7-day returns, and Cash on Delivery available across India.",
  keywords: [
    "Sakpack",
    "Sakpack India",
    "women innerwear",
    "bras for women",
    "cotton panties",
    "palazzo pants",
    "women leggings",
    "cord set",
    "co-ord set women",
    "everyday fashion",
    "loungewear women India",
    "affordable luxury fashion",
    "online women clothing store India",
  ],
  authors: [
    { name: "Sakpack India" },
    { name: "Nexa Solutions", url: "https://www.nexa-solutions.in/" },
  ],
  creator: "Nexa Solutions (https://www.nexa-solutions.in/)",
  publisher: "Sakpack India",
  other: {
    developer: "Nexa Solutions (https://www.nexa-solutions.in/)",
    designer: "Nexa Solutions",
  },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
    date: false,
  },
  alternates: {
    canonical: "./",
  },
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    title: "Sakpack India | Loved By 10,000+ Women | Bras, Panties, Palazzos & Cord Sets",
    description:
      "Explore Sakpack India for premium handcrafted women's innerwear, bras, panties, soft palazzos, comfortable leggings, and luxury cord sets.",
    url: baseUrl,
    siteName: "Sakpack India",
    images: [
      {
        url: `${baseUrl}/logo.png`,
        width: 1200,
        height: 630,
        alt: "Sakpack India Brand Logo",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Sakpack India | Loved By 10,000+ Women | Bras, Panties, Palazzos & Cord Sets",
    description:
      "Explore Sakpack India for premium handcrafted women's innerwear, bras, panties, soft palazzos, comfortable leggings, and luxury cord sets.",
    images: [`${baseUrl}/logo.png`],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Sakpack India",
  url: baseUrl,
  logo: `${baseUrl}/logo.png`,
  description:
    "Premium handcrafted women's innerwear, bras, panties, soft palazzos, comfortable leggings, and luxury cord sets.",
  knowsAbout: [
    "Women's Innerwear",
    "Bras",
    "Panties",
    "Palazzos",
    "Leggings",
    "Cord Sets",
    "Women's Fashion",
  ],
  creator: {
    "@type": "Organization",
    name: "Nexa Solutions",
    url: "https://www.nexa-solutions.in/",
  },
  contactPoint: {
    "@type": "ContactPoint",
    telephone: "+91-9582083441",
    contactType: "customer service",
    areaServed: "IN",
    availableLanguage: ["English", "Hindi"],
  },
  sameAs: [
    "https://www.instagram.com/sakpackindia",
    "https://www.facebook.com/people/Sakpack-India/61594175631081/",
    "https://youtube.com/@sakpackindia",
  ],
};

export default async function RootLayout({ children }) {
  const [quantityDiscount, bundleSettings] = await Promise.all([getQuantityDiscountSettings(), getBundleSettings()]);

  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <meta name="format-detection" content="telephone=no, date=no, email=no, address=no" />
        <link rel="icon" type="image/png" href="/logo.png" />
        <link rel="apple-touch-icon" href="/logo.png" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-3B35X4N265"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', 'G-3B35X4N265');
          `}
        </Script>
      </head>
      <body suppressHydrationWarning>
        <MetaPixel />
        <ToastProvider>
          <CartProvider>
            {children}
            <CartDrawer quantityDiscount={quantityDiscount} bundleSettings={bundleSettings} />
            <FloatingWhatsApp />
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

