"""Rend tools/og/og.html en image de partage 1200x630 (JPEG).
Prérequis : python3 -m http.server 8766 lancé à la racine du dépôt, Playwright + Chrome."""
import asyncio, io, sys
from playwright.async_api import async_playwright
from PIL import Image
OUT = sys.argv[1] if len(sys.argv) > 1 else "og-uh-uh-1200x630.jpg"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        await pg.goto("http://localhost:8766/tools/og/" + (sys.argv[2] if len(sys.argv) > 2 else "og.html") + "", wait_until="networkidle")
        await pg.evaluate("document.fonts.ready")
        png = await pg.screenshot(type="png")
        await b.close()
    Image.open(io.BytesIO(png)).convert("RGB").save(OUT, "JPEG", quality=90, optimize=True, progressive=True, subsampling=0)
    print(OUT, Image.open(OUT).size)
asyncio.run(main())
