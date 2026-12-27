"""Check the production Compose contract without loading any production secrets."""
import json
import os
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
command = ["docker", "compose", "--env-file", os.devnull, "-f", "compose.dokploy.yaml", "config"]
env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "DOCKER_CONFIG")}
env.update(WEB_ORIGIN="https://kricket11.example", TRAEFIK_IP="172.22.0.2",
           POSTGRES_PASSWORD="b"*64, API_PASSWORD="c"*64)
for key in ("WEB_ORIGIN", "TRAEFIK_IP", "POSTGRES_PASSWORD", "API_PASSWORD"):
    result = subprocess.run(command + ["-q"], cwd=root, capture_output=True,
                            env={k: v for k, v in env.items() if k != key})
    assert result.returncode != 0 and key.encode() in result.stderr, key
config = json.loads(subprocess.check_output(command + ["--format", "json"], cwd=root, env=env))
services = config["services"]
assert set(services) == {"db", "seed", "migrate", "api", "grid", "web", "ingress"}
for name, service in services.items():
    assert not service.get("ports") and not service.get("privileged"), name
    assert service.get("network_mode") != "host"
    for volume in service.get("volumes", []):
        if volume["type"] == "bind":
            assert volume["read_only"] and Path(volume["source"]).is_file(), name
    if name not in ("db", "seed", "migrate"):
        assert env["POSTGRES_PASSWORD"] not in str(service), name
    if name not in ("db", "seed", "migrate", "api", "grid"):
        assert env["API_PASSWORD"] not in str(service), name
    if name not in ("seed", "migrate"):
        assert service["healthcheck"] and service["mem_limit"] and service["pids_limit"], name
assert set(services["db"]["networks"]) == {"storage"} and config["networks"]["storage"]["internal"]
assert set(services["ingress"]["networks"]).isdisjoint(services["db"]["networks"])
assert services["api"]["depends_on"]["migrate"]["condition"] == "service_completed_successfully"
assert services["migrate"]["depends_on"]["seed"]["condition"] == "service_completed_successfully"
print("Production environment, mounts, network exposure, resource limits and startup order verified")
