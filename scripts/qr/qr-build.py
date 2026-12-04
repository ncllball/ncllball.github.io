"""Build NCLL's QR forwarders and QR images from scripts/qr/links.json.

    python -I scripts/qr/qr-build.py          build everything
    python -I scripts/qr/qr-build.py --check  only report what would change

For each link it writes:
  QR/go/<slug>/index.html   forwarder page: counts the scan in GA (event qr_scan), then sends the visitor on
  images/qr/<slug>.svg/.png the QR code (points at https://ncllball.github.io/QR/go/<slug>/)
A printed code never has to change: to send it somewhere new, edit "to" in links.json and rebuild.
Needs: pip install segno
"""
import json, pathlib, sys, html
from urllib.parse import urlsplit, urlencode
import segno

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = "https://ncllball.github.io/QR/go/"
GA = "G-RWR33H14KS"
data = json.loads((ROOT / "scripts/qr/links.json").read_text(encoding="utf-8"))
check = "--check" in sys.argv


def target(link):
    """Add UTM tags for ncllball.com destinations; outside sites get the bare link (the scan is still counted here)."""
    to = link["to"]
    if not urlsplit(to).netloc.endswith("ncllball.com") or "utm" not in link:
        return to
    u = link["utm"]
    tags = {"utm_source": "qr", "utm_medium": "print", "utm_campaign": u["campaign"]}
    if u.get("content"):
        tags["utm_content"] = u["content"]
    return to + ("&" if "?" in to else "?") + urlencode(tags)


PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<script async src="https://www.googletagmanager.com/gtag/js?id={ga}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag("js",new Date());gtag("config","{ga}");</script>
<meta content="width=device-width, initial-scale=1.0" name="viewport" />
<meta name="robots" content="noindex" />
<meta http-equiv="refresh" content="2;url={href}" />
<title>North Central Little League</title>
<!-- Built by scripts/qr/qr-build.py from scripts/qr/links.json ({slug}). Don't edit by hand. -->
</head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:3em 1em;color:#00013a">
<p>Taking you to North Central Little League&hellip;</p>
<p><a href="{href}">Tap here if nothing happens.</a></p>
<script>
(function(){{var done=false,to={js};function go(){{if(!done){{done=true;location.replace(to);}}}}
gtag("event","qr_scan",{{qr_link:"{slug}",event_callback:go}});setTimeout(go,800);}})();
</script>
</body>
</html>
"""

changed = []
for link in data["links"]:
    slug = link["slug"]
    href = target(link)
    page = PAGE.format(ga=GA, href=html.escape(href), js=json.dumps(href), slug=slug)
    out = ROOT / "QR/go" / slug / "index.html"
    if not out.exists() or out.read_text(encoding="utf-8") != page:
        changed.append(str(out.relative_to(ROOT)))
        if not check:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(page, encoding="utf-8", newline="\n")
    url = BASE + slug + "/"
    q = segno.make(url, error="m", micro=False)
    for ext, kw in (("svg", {"scale": 10}), ("png", {"scale": 20})):
        img = ROOT / "images/qr" / f"{slug}.{ext}"
        if not img.exists():
            changed.append(str(img.relative_to(ROOT)))
            if not check:
                img.parent.mkdir(parents=True, exist_ok=True)
                q.save(str(img), border=4, dark="#000000", **kw)
    print(f"{slug:12} {url}\n{'':12} -> {href}")

print(("would change: " if check else "changed: ") + (", ".join(changed) or "nothing"))
