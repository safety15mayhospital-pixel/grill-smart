# Security headers and GitHub Pages limits

The application enforces a strict resource policy through a Content-Security-Policy meta element in index.html. It permits same-origin scripts, styles, workers, manifests, and connections; it blocks objects and embedded frames. It deliberately contains no unsafe-inline, inline event handlers, inline styles, or third-party page resources.

IMPORTANT HOSTING LIMITATION: GitHub Pages does not expose custom HTTP response-header configuration. A CSP meta policy cannot enforce frame-ancestors; browsers ignore that directive in a meta element. The app therefore blocks frames loaded inside the app with frame-src none, but this is not the same as preventing another website from framing the app.

For complete clickjacking protection, place the site behind a CDN or reverse proxy that can set HTTP response headers and add at least:

    Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'; frame-ancestors 'none'
    X-Frame-Options: DENY
    X-Content-Type-Options: nosniff
    Referrer-Policy: strict-origin-when-cross-origin

WhatsApp actions open a user-requested external link in a new tab; they do not load WhatsApp scripts, frames, images, or network APIs inside the application origin.
