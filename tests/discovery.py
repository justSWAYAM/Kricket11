"""Verify the public game pages as a crawler with JavaScript disabled."""
import json
import os
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

root = os.getenv("WEB_URL", "http://localhost:3011").rstrip("/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(java_script_enabled=False)
    sitemap = root + "/sitemap.xml"
    assert sitemap in page.request.get(root + "/robots.txt").text()
    urls = {e.text for e in ElementTree.fromstring(page.request.get(sitemap).body()).findall(".//{*}loc")}
    assert len(urls) == 8 and root + "/" in urls
    titles, descriptions = set(), set()
    for url in sorted(urls):
        assert url.startswith(root + "/") and "#" not in url
        response = page.goto(url, wait_until="domcontentloaded")
        assert response.status == 200, url
        assert "nonce-" in response.headers["content-security-policy"]
        assert "Kricket11" in page.title() and page.locator("h1").count() == 1
        titles.add(page.title())
        descriptions.add(page.locator("meta[name=description]").get_attribute("content"))
        assert page.locator("link[rel=canonical]").get_attribute("href") == url
        assert page.locator('meta[property="og:url"]').get_attribute("content") == url
        assert page.locator('meta[name="twitter:card"]').get_attribute("content") == "summary_large_image"
        schema = json.loads(page.locator('script[type="application/ld+json"]').text_content())
        assert schema["url"] == url
        assert set(page.locator(".gameGuide a").evaluate_all("links=>links.map(a=>a.href)")) == urls - {url}
    assert len(titles) == len(descriptions) == len(urls)
    assert page.request.get(schema["image"]).headers["content-type"] == "image/jpeg"
    print(f"Verified {len(urls)} server-rendered pages, sitemap, metadata, links and structured data")
    browser.close()
