from html.parser import HTMLParser
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
BUILD_ID = "20261222-07"

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.local_assets = []
        self.external_resources = []
        self.inline_handlers = []
        self.inline_styles = []
        self.inline_scripts = 0
        self.iframes = 0
        self.csp = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if tag == "iframe":
            self.iframes += 1
        if tag == "script" and not attrs.get("src"):
            self.inline_scripts += 1
        for name, value in attrs.items():
            value = value or ""
            if name.lower().startswith("on"):
                self.inline_handlers.append((tag, name))
            if name.lower() == "style":
                self.inline_styles.append(tag)
            if name in ("src", "href"):
                if value.startswith("./") and not value.startswith("./#"):
                    self.local_assets.append(value[2:].split("?", 1)[0].split("#", 1)[0])
                elif value.startswith(("https://", "http://")) and tag != "a":
                    self.external_resources.append((tag, name, value))
        if tag == "meta" and attrs.get("http-equiv", "").lower() == "content-security-policy":
            self.csp.append(attrs.get("content", ""))

page = (ROOT / "index.html").read_text(encoding="utf-8")
js = (ROOT / "app.js").read_text(encoding="utf-8")
service_worker = (ROOT / "sw.js").read_text(encoding="utf-8")
css = (ROOT / "styles.css").read_text(encoding="utf-8")
parser = PageParser()
parser.feed(page)

duplicates = sorted({item for item in parser.ids if parser.ids.count(item) > 1})
if duplicates:
    raise SystemExit("Duplicate HTML ids: " + ", ".join(duplicates))

used_ids = set(re.findall(r'\$\("([A-Za-z0-9_-]+)"\)', js))
missing_ids = sorted(used_ids - set(parser.ids))
if missing_ids:
    raise SystemExit("JavaScript references missing HTML ids: " + ", ".join(missing_ids))

missing_assets = sorted({name for name in parser.local_assets if name and not (ROOT / name).is_file()})
if missing_assets:
    raise SystemExit("Missing local web assets: " + ", ".join(missing_assets))

css_lower = css.lower()
js_lower = js.lower()
if "@import" in css_lower or "url(https://" in css_lower or "url(http://" in css_lower or "url(//" in css_lower:
    raise SystemExit("External CSS imports or remote CSS resources are not allowed.")
for unsafe_token in ("eval(", "new function(", "document.write("):
    if unsafe_token in js_lower:
        raise SystemExit("Unsafe dynamic JavaScript execution primitive found: " + unsafe_token)

if parser.inline_scripts:
    raise SystemExit("Inline scripts are not allowed; move code to app.js.")
if parser.inline_handlers:
    raise SystemExit("Inline event handlers are not allowed: " + repr(parser.inline_handlers))
if parser.inline_styles:
    raise SystemExit("Inline style attributes are not allowed under the strict style-src policy.")
if parser.external_resources:
    raise SystemExit("Unapproved external resources found: " + repr(parser.external_resources))
if parser.iframes:
    raise SystemExit("Unexpected iframe element found in the application shell.")
if len(parser.csp) != 1:
    raise SystemExit("Exactly one Content-Security-Policy meta tag is required.")

directives = {}
for directive in parser.csp[0].split(";"):
    parts = directive.strip().split()
    if parts:
        directives[parts[0].lower()] = parts[1:]

required_directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'"],
    "style-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-src": ["'none'"],
    "connect-src": ["'self'"],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'"],
}
for name, expected in required_directives.items():
    if directives.get(name) != expected:
        raise SystemExit("CSP directive is missing or too permissive: " + name)
for name, expected in {"img-src": ["'self'", "data:", "blob:"], "font-src": ["'self'", "data:"]}.items():
    if directives.get(name) != expected:
        raise SystemExit("CSP directive is missing or too permissive: " + name)
if "frame-ancestors" in directives:
    raise SystemExit("Do not put frame-ancestors in a meta policy; browsers ignore it there. Configure it as an HTTP response header.")
print("CSP meta policy: OK (strict self-only resources; frame-ancestors requires an HTTP header)")

required_views = {"view-pos", "view-orders", "view-kitchen", "view-prep", "view-menu", "view-reports", "view-settings", "view-inventory", "view-waste", "view-recipes", "view-purchases", "view-shifts", "view-customers"}
found_views = set(re.findall(r'id="(view-[a-z]+)"\s+data-view-section', page))
if required_views != found_views:
    raise SystemExit("Missing or unexpected navigation sections: " + repr(sorted(required_views ^ found_views)))

manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
if manifest.get("start_url") != "./" or manifest.get("scope") != "./":
    raise SystemExit("Web manifest must use relative start_url and scope for GitHub Pages project paths.")

if not re.search(r'var BUILD_ID\s*=\s*"' + re.escape(BUILD_ID) + r'"', service_worker):
    raise SystemExit("Service worker BUILD_ID does not match " + BUILD_ID)
all_versions = re.findall(r'20261222-\d+', page + "\n" + js + "\n" + service_worker)
if not all_versions or set(all_versions) != {BUILD_ID}:
    raise SystemExit("Mismatched or stale build query versions: " + repr(sorted(set(all_versions))))
if 'navigator.serviceWorker.register("./sw.js?build=' + BUILD_ID + '"' not in js:
    raise SystemExit("app.js does not register the matching Service Worker build.")
if "grill-smart-web-" not in service_worker or 'key.indexOf("grill-smart-web-") === 0' not in service_worker:
    raise SystemExit("Service Worker must scope cache cleanup to grill-smart-web-* only.")
if "key !== CACHE_NAME" not in service_worker:
    raise SystemExit("Service Worker must preserve its active cache during cleanup.")
if re.search(r'localStorage|sessionStorage', service_worker):
    raise SystemExit("Service Worker must not access application storage.")
if "caches.delete(key)" not in service_worker:
    raise SystemExit("Service Worker no longer removes obsolete app caches.")

print("HTML ids: OK (" + str(len(parser.ids)) + ")")
print("JavaScript DOM references: OK (" + str(len(used_ids)) + ")")
print("Local assets: OK (" + str(len(set(parser.local_assets))) + ")")
print("Navigation views: OK (" + str(len(required_views)) + ")")
print("PWA manifest: OK")
print("PWA build ID and versioned assets: OK (" + BUILD_ID + ")")
print("Service Worker cache isolation: OK")

for required in ("inventoryForm", "stockMovementForm", "wasteForm", "wasteInventory", "wasteQty", "wasteReason", "wasteNotes", "wasteTableBody", "wasteFilters", "wasteSearch", "recipeForm", "purchaseForm", "supplierForm", "openShiftForm", "treasuryForm", "closeShiftForm", "customerForm", "accountingStatement", "testDataSettingsBtn", "clearTestDataBtn"):
    if required not in parser.ids:
        raise SystemExit("Missing new-module control: " + required)
print("Inventory, waste/losses, purchasing, shift, customer, accounting and test controls: OK")
