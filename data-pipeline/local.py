"""Local-only PostgreSQL cluster; no TCP listener or production configuration."""
from pathlib import Path
import os
import subprocess
import sys

import psycopg

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "database" / "sql"
EDITORIAL = ROOT / "database" / "editorial"
PG = ROOT / ".pgdata"


def connect():
    if os.getenv("CRICKET_DATABASE_URL"):
        return psycopg.connect(os.environ["CRICKET_DATABASE_URL"])
    return psycopg.connect(host=str(PG), port=5432, dbname="postgres")


if __name__ == "__main__":
    bin_path = Path(os.getenv("PG_BIN", "/opt/homebrew/opt/postgresql@18/bin"))
    if sys.argv[1:] == ["start"]:
        if not PG.exists():
            subprocess.run([bin_path / "initdb", "-D", PG, "--encoding=UTF8",
                            "--locale=C", "--auth-local=trust", "--auth-host=reject"], check=True)
        subprocess.run([bin_path / "pg_ctl", "-D", PG, "-l", PG / "server.log",
                        "-o", f"-h '' -k '{PG}'", "start"], check=True)
    elif sys.argv[1:] == ["stop"]:
        subprocess.run([bin_path / "pg_ctl", "-D", PG, "stop"], check=True)
    else:
        sys.exit("Usage: python local.py start|stop")
