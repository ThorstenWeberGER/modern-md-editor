"""Render docs/hero-banner.html to docs/hero-banner.png,
with --icon, vscode/icon.html to vscode/icon.png (256x256),
with --logo, docs/publisher-logo.html to docs/publisher-logo.png (512x512).

Run from the repository root:

    python docs/render_banner.py
    python docs/render_banner.py --icon
    python docs/render_banner.py --logo

Needs Playwright (`pip install playwright && playwright install chromium`);
falls back to the machine's own Chrome if the bundled Chromium is missing.
Output is 2400x840 (1200x420 CSS px at 2x), sharp at README width on a
high-DPI screen.
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

DOCS = Path(__file__).parent
WIDTH, HEIGHT, SCALE = 1200, 420, 2


def main() -> None:
    src = (DOCS / "hero-banner.html").resolve()
    out = DOCS / "hero-banner.png"
    width, height, transparent = WIDTH, HEIGHT, False
    if "--icon" in sys.argv:
        src = (DOCS.parent / "vscode" / "icon.html").resolve()
        out = DOCS.parent / "vscode" / "icon.png"
        width, height, transparent = 128, 128, True
    if "--logo" in sys.argv:
        src = (DOCS / "publisher-logo.html").resolve()
        out = DOCS / "publisher-logo.png"
        width, height, transparent = 256, 256, True
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception:
            browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(
            viewport={"width": width, "height": height},
            device_scale_factor=SCALE,
        )
        page.goto(src.as_uri())
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(300)
        page.screenshot(path=str(out), omit_background=transparent)
        browser.close()
    print(f"Wrote {out} ({width * SCALE}x{height * SCALE})")


if __name__ == "__main__":
    main()
