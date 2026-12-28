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
    for page in (host, guest):
        expect(page.locator(".series")).to_have_count(0)
    expect(guest.get_by_role("timer", name="You")).to_have_text("01:45")
    expect(host.get_by_role("timer", name="You")).to_have_text("01:43")
    expect(guest.get_by_role("timer", name="You")).to_have_text("01:45")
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
    expect(guest.locator(".series")).to_have_count(0)
    host.get_by_role("button", name="Rematch").click()
    expect(guest.locator(".rematchNotice")).to_have_text("Rematch requested")
    for page in (host, guest):
        expect(page.locator(".series")).to_have_count(0)
    guest.get_by_role("button", name="Accept rematch").click()
    expect(guest.get_by_role("combobox")).to_be_enabled(timeout=8000)
    for page in (host, guest):
        expect(page.locator(".series dt")).to_have_text(["You", "Opponent"])
        expect(page.locator(".series dd")).to_have_text(["1", "0"] if page == host else ["0", "1"])
    expect(host.get_by_role("timer", name="You")).to_have_text("01:45")
    expect(guest.locator(".grid td button")).to_have_count(9)
    # Reserve distinct players for a full board, including scarce intersections.
    tags = guest.locator(".grid td button").evaluate_all(
        "buttons => buttons.map(b => b.getAttribute('aria-label').split(' × '))")
    options = [[p["name"] for p in players if set(pair).issubset(p["tags"])] for pair in tags]
    picks = {}
    def solve():
        if len(picks) == 9:
            return True
        cell = min(set(range(9)) - picks.keys(), key=lambda i: len(options[i]))
        for name in options[cell]:
            if name not in picks.values():
                picks[cell] = name
                if solve():
                    return True
                del picks[cell]
        return False
    assert solve()
    for i, cell in enumerate([0, 1, 2, 4, 3, 5, 7, 6, 8]):
        page = host if i % 2 else guest
        page.locator(".grid td").nth(cell).get_by_role("button").click()
        page.get_by_role("combobox").fill(picks[cell])
        page.get_by_role("combobox").press("Enter")
    for page in (host, guest):
        expect(page.locator(".surface .gridDraw")).to_have_text("Match drawn")
        expect(page.locator(".series dd")).to_have_text(["1", "0"] if page == host else ["0", "1"])
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    guest.get_by_role("button", name="Rematch").click()
    host.get_by_role("button", name="Accept rematch").click()
    expect(host.get_by_role("combobox")).to_be_enabled(timeout=8000)
    guest.get_by_role("button", name="Forfeit game").click()
    expect(host.locator(".series")).to_contain_text("You win the series!")
    guest.reload()
    expect(guest.locator(".series")).to_contain_text("Opponent wins the series")
    host.get_by_role("button", name="Back to rooms").click()
    expect(guest.locator(".rematchNotice")).to_contain_text("Opponent left")
    expect(host.locator(".roomLobby")).to_be_visible()
    browser.close()
