"""Create isolated source inputs. No expected answers or product code."""

import json
import os
from pathlib import Path
import subprocess
import sys

WEB = """import type { Payment } from '@shop/payments-v1';
declare const paymentsClient: { createPayment(): Promise<Payment> };
export function checkout() { return pay(); }
async function pay() { const p = await paymentsClient.createPayment(); return p.amount_cents; }
function legacy(p: any) { return p.amount_cents; }"""
TYPE = "export interface Payment { amount_cents: number }"


def git(repo, *args):
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith("GIT_")}
    env.update(
        GIT_CONFIG_GLOBAL=os.devnull,
        GIT_CONFIG_NOSYSTEM="1",
        GIT_AUTHOR_NAME="Fixture",
        GIT_COMMITTER_NAME="Fixture",
        GIT_AUTHOR_EMAIL="lab@example.invalid",
        GIT_COMMITTER_EMAIL="lab@example.invalid",
        GIT_AUTHOR_DATE="2026-12-20T00:00:00+0000",
        GIT_COMMITTER_DATE="2026-12-20T00:00:00+0000",
    )
    return subprocess.check_output(
        ["git", "-c", "core.autocrlf=false", *args], cwd=repo, env=env
    )


def commit(repo, files, message):
    if not repo.exists():
        repo.mkdir()
        git(
            repo,
            "init",
            "-q",
            "--initial-branch=main",
            "--object-format=sha1",
            "--template=",
        )
    for path, content in files.items():
        file = repo / path
        file.parent.mkdir(exist_ok=True, parents=True)
        file.write_bytes(content.encode())
    git(repo, "add", "--", *files)
    git(repo, "commit", "-q", "--no-gpg-sign", "-m", message)
    return git(repo, "rev-parse", "HEAD").decode().strip()


def prepare(root):
    root.mkdir()
    pins = {}
    for name in ("payments", "decoy"):
        route = {
            "operation": "createPayment",
            "method": "POST",
            "path": "/payments",
            "responseType": "Payment",
            "service": name,
        }
        pins[name] = commit(
            root / name, {"api/payment.ts": TYPE, "route.json": json.dumps(route)}, name
        )
    path = "src/checkout.ts"
    pins["web"] = commit(root / "web", {path: WEB}, "original")
    changed = commit(
        root / "web",
        {path: WEB.replace("return p.amount_cents;", "return 0;", 1)},
        "remove typed read",
    )
    profile = {
        "pins": pins,
        "binding": {
            "consumer": "web",
            "package": "@shop/payments-v1",
            "registry": "fixture.invalid",
            "version": "1.0.0",
            "provider": "payments",
            "revision": pins["payments"],
            "file": "api/payment.ts",
            "export": "Payment",
            "route": "route.json",
        },
    }
    for name, state in [
        ("baseline", profile),
        ("edited", dict(profile, pins=dict(pins, web=changed))),
        ("unbound", {"pins": pins}),
    ]:
        (root / f"{name}.json").write_bytes(json.dumps(state, indent=2).encode())


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: prepare_fixtures.py NEW_DIRECTORY")
    prepare(Path(sys.argv[1]))
