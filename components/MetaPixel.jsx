"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Public identifier (visible in page source on every site that uses a pixel),
// not a secret.
const PIXEL_ID = "1153573460591911";

// Staff pages would pollute ad audiences, and password-reset URLs must never be
// sent to a third party.
const EXCLUDED_PATHS = ["/admin", "/reset-password"];

// Meta's standard base snippet.
function initPixel() {
  if (window.fbq) return;

  const fbq = function () {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
    else fbq.queue.push(arguments);
  };
  window.fbq = window._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  // PageView is sent from the effect below on each route change; without this
  // the library also sends its own on history changes and double counts.
  fbq.disablePushState = true;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  fbq("init", PIXEL_ID);
}

export default function MetaPixel() {
  const pathname = usePathname();
  const lastPath = useRef(null);
  const excluded = EXCLUDED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (excluded) return;

    initPixel();
    window.fbq("track", "PageView");
  }, [pathname, excluded]);

  if (excluded) return null;

  return (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        height="1"
        width="1"
        style={{ display: "none" }}
        src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`}
        alt=""
      />
    </noscript>
  );
}
