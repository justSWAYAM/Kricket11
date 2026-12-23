"""Local Compose integration check. Only remove records created by this run."""
import secrets
import uuid
import subprocess
from playwright.sync_api import sync_playwright, expect

origin = "http://localhost:3011"
username = "test_" + secrets.token_hex(8)
password = secrets.token_urlsafe(24)


def sql(query):
    return subprocess.check_output(["docker","compose","exec","-T","db","psql","-U","postgres",
                                    "-d","cricket","-At","-v","ON_ERROR_STOP=1","-c",query]).decode().strip()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    try:
        page = browser.new_page()
        page.goto(origin,wait_until="domcontentloaded")
        api = page.request
        assert api.get(origin+"/api/admin").status==403
        assert api.post(origin+"/api/sync",data={}).status==401
        assert api.get(origin+"/api/auth/google/callback?code=x&state=y",max_redirects=0).headers["location"].endswith("?login=failed")
        click = lambda s: page.get_by_role("button",name=s,exact=True).click()
        click("Top 10")
        click("Reveal answers")
        click("Profile")
        section=lambda name:page.get_by_role("radio",name=name,exact=True).click()
        expect(page.locator(".playerResults")).to_have_count(0)
        section("Results")
        expect(page.locator("h3")).to_contain_text("1 result")
        section("Guest")
        click("Flick the fox")
        page.get_by_label("Favourite team").select_option("IND")
        page.reload()
        expect(page.get_by_label("Favourite team")).to_have_value("IND")
        expect(page.get_by_role("button",name="Flick the fox",exact=True)).to_have_attribute("aria-pressed","true")
        section("Register")
        page.get_by_label("Username").fill(username)
        page.get_by_label("Password").fill(password)
        with page.expect_navigation(wait_until="domcontentloaded"):
            click("Create account")
        expect(page.locator("h2")).to_have_text(username)
        profile=api.get(origin+"/api/me").json()["user"]
        assert profile["favoriteTeam"]=="IND" and profile["avatar"]=="fox"
        click("Pip the penguin")
        page.get_by_label("Favourite team").select_option("MI")
        click("Save profile")
        expect(page.get_by_text("Profile saved")).to_be_visible()
        assert api.post(origin+"/api/admin",data={}).status==403
        with page.expect_response("**/api/sync"):
            click("Import guest practice history")
        expect(page.get_by_text("Synced",exact=True)).to_be_visible()
        section("Results")
        expect(page.locator("h3")).to_contain_text("1 result")
        page.context.set_offline(True)
        click("Games menu")
        click("Top 10")
        page.get_by_role("radio",name="Hard").click()
        click("Reveal answers")
        click("Profile")
        section("Results")
        expect(page.locator("h3")).to_contain_text("2 results")
        with page.expect_response("**/api/sync") as upload:
            page.context.set_offline(False)
        assert upload.value.ok
        click("Daily")
        expect(page.locator("#daily .dailyCard")).to_have_count(4)
        info=api.get(origin+"/api/me").json()
        assert len(info["results"])==2, info
        assert api.get(origin+"/api/daily").status==404
        assert api.post(origin+"/api/daily/answer",data={}).status==404
        assert api.post(origin+"/api/sync",data={"accountId":info["user"]["id"],"rows":[{**info["results"][0],"game":"Daily"}]}).status==400
        mystery=api.get(origin+"/api/mystery").json()
        assert mystery["guesses"]==[] and mystery["accountId"]==info["user"]["id"]
        answer=sql(f"""SELECT key FROM app."MysteryDay",jsonb_each_text(scores) WHERE day='{mystery["day"]}' AND value='100'""")
        attempt={"day":mystery["day"],"round":1,"budget":20,"accountId":mystery["accountId"],"player":answer}
        assert api.post(origin+"/api/mystery",data={**attempt,"day":"2001-01-01"}).status==409
        assert api.post(origin+"/api/mystery",data={**attempt,"player":"unknown"}).status==400
        for _ in range(2):
            guesses=api.post(origin+"/api/mystery",data=attempt).json()["guesses"]
            assert len(guesses)==1 and guesses[0]["id"]==answer and guesses[0]["score"]==100
            assert guesses[0]["matches"]>=50 and guesses[0]["country"] and guesses[0]["role"]
        run={**info["results"][0],"key":str(uuid.uuid4()),"game":"Higher or Lower",
             "detail":"Streak","score":23,"total":24}
        def upload_run(**changes):
            return api.post(origin+"/api/sync",data={"accountId":info["user"]["id"],"rows":[{**run,**changes}]})
        assert upload_run(total=23).status==400
        assert upload_run(game="Top 10").status==400
        assert upload_run(score=2147483647,total=2147483648).status==400
        assert upload_run().json()["added"]==1
        assert upload_run().json()["added"]==0
        assert upload_run(key=str(uuid.uuid4()),detail="Practice",score=8,total=10).ok
        assert api.post(origin+"/api/auth/logout",data={},headers={"Origin":"https://example.org"}).status==403
        assert api.post(origin+"/api/auth/logout",data={}).ok
        assert api.get(origin+"/api/me").json()["user"] is None
        second=browser.new_context()
        client=second.request
        assert client.post(origin+"/api/auth/login",data={"username":username,"password":password}).ok
        account=client.get(origin+"/api/me").json()
        assert account["user"]["avatar"]=="penguin" and account["user"]["favoriteTeam"]=="MI"
        results=account["results"]
        assert len(results)==5 and any(r["key"]==run["key"] and r["score"]==23 for r in results)
        assert sum(r["game"]=="Mystery Player" for r in results)==1
        assert client.get(origin+"/api/mystery").json()["guesses"]==guesses
        assert client.post(origin+"/api/feedback",data={"game":"Grid","message":username}).ok
        sql(f"""UPDATE app."Account" SET admin=true WHERE username='{username}'""")
        admin=client.get(origin+"/api/admin").json()
        feedback=next(f for f in admin["feedback"] if f["message"]==username)
        assert client.post(origin+"/api/admin",data={"type":"feedback","id":feedback["id"],"resolved":True}).ok
        assert sql(f"""SELECT resolved FROM app."Feedback" WHERE message='{username}'""")=="t"
        assert client.post(origin+"/api/admin",data={"type":"alias","id":"ffffffff","alias":"test"}).status==400
        assert client.post(origin+"/api/admin",data={"type":"schedule","day":"2000-01-01",
                          "first":"ba607b88","second":"ba607b88","metric":"runs"}).status==400
        print("Guest import, sessions, daily checklist, second device, access controls and feedback passed")
    finally:
        browser.close()
        sql(f"""DELETE FROM app."Feedback" WHERE message='{username}';
                DELETE FROM app."MysteryRun" WHERE owner IN (SELECT 'user:'||id FROM app."Account" WHERE username='{username}');
                DELETE FROM app."Account" WHERE username='{username}'""")
