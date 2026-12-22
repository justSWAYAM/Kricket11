"""Two isolated browsers through the same public WebSocket route used by Grid."""
import os
import subprocess
from playwright.sync_api import sync_playwright, expect

url = os.getenv("WEB_URL", "http://localhost:3011")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    host = browser.new_page()
    guest = browser.new_page(viewport={"width": 390, "height": 820})
    connections = []
    for page in (host, guest):
        page.on("websocket", lambda ws: connections.append(ws) if ws.url.endswith("/grid-live") else None)
        page.goto(url + "/#Grid")
        page.get_by_role("button", name="Online rooms").click()
        expect(page.get_by_role("button", name="Refresh")).to_be_enabled(timeout=10000)
    host.get_by_role("button", name="Create room").click()
    expect(host.get_by_label("Board timer")).to_have_value("150")
    host.get_by_label("Board timer").fill("105")
    host.get_by_label("Password (optional)").fill("cricket")
    host.get_by_role("button", name="Create", exact=True).click()
    code = host.locator(".roomDetails b").inner_text().split()[-1]
    guest.get_by_role("button", name="Refresh").click()
    card = guest.locator(".roomCard").filter(has_text=code)
    expect(card).to_contain_text("105s")
    assert guest.evaluate("document.documentElement.scrollWidth <= innerWidth")
    card.get_by_role("button").click()
    guest.get_by_label("Password (optional)").fill("cricket")
    guest.get_by_role("button", name="Join", exact=True).first.click()
    expect(host.get_by_role("combobox")).to_be_enabled(timeout=8000)
    expect(guest.get_by_role("combobox")).to_be_disabled()
    cell = host.locator(".grid td button").first
    tags = cell.get_attribute("aria-label").split(" × ")
    players = host.request.get(url + "/api/games").json()["players"]
    player = next(p for p in players if all(tag in p["tags"] for tag in tags))
    cell.click()
    host.get_by_role("combobox").fill(player["name"])
    host.get_by_role("combobox").press("Enter")
    expect(guest.get_by_role("combobox")).to_be_enabled()
    if os.getenv("GRID_TEST_FAILOVER") == "1":
        assert url == "http://localhost:3011"
        gateways = subprocess.check_output(["docker", "compose", "ps", "-q", "grid"], text=True).splitlines()
        assert len(gateways) == 2
        count = len(connections)
        try:
            subprocess.run(["docker", "stop", "-t", "3", gateways[0]], check=True)
            for _ in range(100):
                if len(connections) > count:
                    break
                guest.wait_for_timeout(100)
            assert len(connections) > count, "Expected a WebSocket to reconnect"
            for page in (host, guest):
                expect(page.locator(".roomDetails [role=status]")).to_be_empty(timeout=10000)
                expect(page.locator(".grid td").first).to_contain_text(player["name"])
            expect(guest.get_by_role("combobox")).to_be_enabled()
            guest.get_by_role("button", name="Forfeit game").click()
            expect(host.locator(".scorebar")).to_contain_text("You win!")
        finally:
            subprocess.run(["docker", "start", gateways[0]], check=True)
    else:
        guest.reload()
        expect(guest.locator(".grid td").first).to_contain_text(player["name"])
        guest.get_by_role("button", name="Forfeit game").click()
    expect(host.locator(".scorebar")).to_contain_text("You win!")
    host.get_by_role("button", name="Back to rooms").click()
    expect(host.locator(".roomLobby")).to_be_visible()
    browser.close()
