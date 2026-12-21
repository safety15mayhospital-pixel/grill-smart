from html.parser import HTMLParser
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.local_assets = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        for key in ("src", "href"):
            value = attrs.get(key, "")
            if value.startswith("./") and not value.startswith("./#"):
                self.local_assets.append(value[2:].split("?", 1)[0].split("#", 1)[0])

page = (ROOT / "index.html").read_text(encoding="utf-8")
js = (ROOT / "app.js").read_text(encoding="utf-8")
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

required_views = {"view-pos", "view-orders", "view-kitchen", "view-prep", "view-menu", "view-reports", "view-settings", "view-inventory", "view-recipes", "view-purchases", "view-shifts", "view-customers"}
found_views = set(re.findall(r'id="(view-[a-z]+)"\s+data-view-section', page))
if required_views != found_views:
    raise SystemExit("Missing or unexpected navigation sections: " + repr(sorted(required_views ^ found_views)))

manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
if manifest.get("start_url") != "./" or manifest.get("scope") != "./":
    raise SystemExit("Web manifest must use relative start_url and scope for GitHub Pages project paths.")

print("HTML ids: OK (" + str(len(parser.ids)) + ")")
print("JavaScript DOM references: OK (" + str(len(used_ids)) + ")")
print("Local assets: OK (" + str(len(set(parser.local_assets))) + ")")
print("Navigation views: OK (" + str(len(required_views)) + ")")
print("PWA manifest: OK")

for required in ("inventoryForm", "stockMovementForm", "recipeForm", "purchaseForm", "supplierForm", "openShiftForm", "treasuryForm", "closeShiftForm", "customerForm", "accountingStatement", "testDataSettingsBtn", "clearTestDataBtn"):
    if required not in parser.ids:
        raise SystemExit("Missing new-module control: " + required)
print("Inventory, purchasing, shift, customer, accounting and test controls: OK")

service_worker = (ROOT / "sw.js").read_text(encoding="utf-8")
for asset in ("index.html", "styles.css", "app.js", "manifest.webmanifest"):
    if asset not in service_worker:
        raise SystemExit("Service worker does not cache required asset: " + asset)
print("Offline cache list: OK")
