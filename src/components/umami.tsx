import Script from "next/script";

/**
 * Umami (umami.is) page-view counting. Cookieless, no personal data. Off unless
 * NEXT_PUBLIC_UMAMI_WEBSITE_ID is set, so forks and local dev send nothing.
 * Set NEXT_PUBLIC_UMAMI_SCRIPT_URL to use a self-hosted Umami instead of Umami Cloud.
 */
export const UMAMI_WEBSITE_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID?.trim() || "";
const UMAMI_SCRIPT_URL = process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL?.trim() || "https://cloud.umami.is/script.js";

/**
 * Runs in the browser before each event is sent. It:
 * - drops everything from the big-screen wall pages (/wall, /wall/play, /wall/render, ...), which
 *   are long-running displays (and the video export's headless browser) that would skew the numbers;
 * - hides secret invite tokens in /invite/<token> so they never reach the analytics service.
 * Query strings are already dropped by data-exclude-search.
 */
const BEFORE_SEND = `window.__umamiBeforeSend=function(type,payload){
  try{
    if(/^\\/wall(\\/|$)/.test(location.pathname))return false;
    var scrub=function(u){return typeof u==="string"?u.replace(/\\/invite\\/[^/?#]+/g,"/invite/_"):u};
    if(payload){payload.url=scrub(payload.url);payload.referrer=scrub(payload.referrer);}
  }catch(e){}
  return payload;
};`;

export function Umami() {
  if (!UMAMI_WEBSITE_ID) return null;
  return (
    <>
      <Script id="umami-before-send" strategy="afterInteractive">
        {BEFORE_SEND}
      </Script>
      <Script
        src={UMAMI_SCRIPT_URL}
        strategy="afterInteractive"
        data-website-id={UMAMI_WEBSITE_ID}
        data-before-send="__umamiBeforeSend"
        data-exclude-search="true"
        data-do-not-track="true"
      />
    </>
  );
}
