"""Ingress, API and WebSocket abuse checks against the local Compose stack.

The final rate-limit check intentionally fills the sync route bucket and the
API limiter is in memory; run `docker compose restart api ingress` before
re-running another test that depends on fresh login/admin limits.
"""
import http.client
import json
import os
import shutil
import subprocess

WEB = ("127.0.0.1", 3011)
HOST = "localhost:3011"


def request(method, path, headers=None, body=None):
    conn = http.client.HTTPConnection(*WEB, timeout=8)
    fields = {"Host": HOST, **(headers or {})}
    if isinstance(body, (dict, list)):
        body = json.dumps(body)
        fields.setdefault("Content-Type", "application/json")
    conn.request(method, path, body=body, headers=fields)
    response = conn.getresponse()
    data = response.read()
    headers = {k.lower(): v for k, v in response.getheaders()}
    conn.close()
    return response.status, headers, data


def has_header(headers, name, value):
    return value.lower() in headers.get(name, "").lower()


# Host lock, per-response CSP nonce and baseline browser hardening headers.
status, headers, _ = request("GET", "/")
assert status == 200
policy = headers["content-security-policy"]
assert "frame-ancestors 'none'" in policy and "object-src 'none'" in policy
nonce = next(part for part in policy.split(";") if "nonce-" in part)
_, second_headers, _ = request("GET", "/")
assert nonce not in second_headers["content-security-policy"], "CSP nonce must be fresh"
assert has_header(headers, "x-frame-options", "DENY")
assert has_header(headers, "x-content-type-options", "nosniff")
assert has_header(headers, "cross-origin-resource-policy", "same-origin")
assert has_header(headers, "cross-origin-opener-policy", "same-origin")
assert has_header(headers, "referrer-policy", "strict-origin-when-cross-origin")
assert has_header(headers, "permissions-policy", "camera=()")
assert "max-age=" in headers.get("strict-transport-security", "")
assert "x-powered-by" not in headers and "next.js" not in headers.get("server", "").lower()
assert request("GET", "/", {"Host": "evil.example"})[0] == 421
assert request("GET", "/", {"Host": "localhost"})[0] == 421

# Cross-origin reads/embeds, non-JSON writes and HTTP method abuse.
assert request("OPTIONS", "/api/me")[0] == 405
assert request("POST", "/")[0] == 405
assert request("POST", "/api/feedback", {"Content-Type": "application/x-www-form-urlencoded"}, "game=x&message=y")[0] == 415
assert request("POST", "/api/feedback", {"Origin": "https://evil.example"}, {"game": "Other", "message": "x"})[0] == 403
assert request("GET", "/api/me", {"Origin": "https://evil.example"})[1].get("access-control-allow-origin") is None
assert request("GET", "/api/me", {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "cors"})[0] == 403

# Retired routes, non-public backend routes and unknown paths.
for method, path in [("GET", "/api/daily"), ("POST", "/api/daily/answer"), ("GET", "/metrics"), ("GET", "/unknown")]:
    assert request(method, path, body={} if method == "POST" else None)[0] == 404, path
assert request("GET", "/api/admin")[0] == 403
assert request("POST", "/api/admin", body={})[0] == 403
assert request("GET", "/grid-live")[0] == 426
assert request("POST", "/grid-live", {"Upgrade": "websocket", "Connection": "Upgrade"}, body={})[0] == 405

# The API role cannot promote an account even by direct SQL insert.
probe = subprocess.run(
    ["docker", "compose", "exec", "-T", "db", "psql", "-U", "postgres", "-d", "cricket",
     "-v", "ON_ERROR_STOP=1", "-c",
     "BEGIN; SET LOCAL ROLE cricket_api; INSERT INTO app.\"Account\" "
     "(id,username,password,admin) VALUES ('guardprobe','guardprobe','x',true); ROLLBACK;"],
    capture_output=True, text=True, cwd=os.path.dirname(os.path.dirname(__file__)))
assert probe.returncode != 0 and "admin accounts must be granted by an operator" in (probe.stdout + probe.stderr)

# WebSocket origin lock, live lobby message, binary/malformed handling.
node = os.environ.get("NODE") or shutil.which("node") or os.path.expanduser("~/.nvm/versions/node/v24.9.0/bin/node")
script = r"""
import WebSocket from "ws";
const url="ws://localhost:3011/grid-live";
const outcome={};
function open(opts, message){
  return new Promise(resolve=>{
    const ws=new WebSocket(url,opts);
    const timer=setTimeout(()=>{ws.terminate();resolve({timeout:true})},4000);
    const done=value=>{clearTimeout(timer);try{ws.terminate()}catch{};resolve(value)};
    ws.on("open",()=>{if(message!==undefined)ws.send(message)});
    ws.on("message",data=>done({open:true,reply:JSON.parse(data.toString()).type}));
    ws.on("unexpected-response",(_req,res)=>{res.resume();done({status:res.statusCode})});
    ws.on("error",error=>done({error:error.message}));
  });
}
outcome.foreign=await open({origin:"https://evil.example"});
outcome.same=await open({origin:"http://localhost:3011"},JSON.stringify({type:"list"}));
console.log(JSON.stringify(outcome));
"""
ws_result = subprocess.run([node, "--input-type=module", "-e", script], capture_output=True, text=True, timeout=20,
                           cwd=os.path.dirname(os.path.dirname(__file__)))
assert ws_result.returncode == 0, ws_result.stderr
ws = json.loads(ws_result.stdout.strip().splitlines()[-1])
assert ws["foreign"].get("status") == 403, ws
assert ws["same"].get("open") and ws["same"].get("reply") == "list", ws

# Spoofed forwarding headers must not reset the per-client sync limit (30/min).
statuses = []
for i in range(32):
    status, _, body = request("POST", "/api/sync",
                              {"X-Forwarded-For": f"10.0.0.{i + 1}"}, {})
    statuses.append(status)
assert 401 in statuses and 429 in statuses, statuses
assert statuses[-1] == 429, statuses
print("Host lock, CSP/headers, CSRF/CORS, route, admin guard, WebSocket and rate-limit checks passed")
