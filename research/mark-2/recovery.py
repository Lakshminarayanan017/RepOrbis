"""Disposable SQLite publication and disclosure experiments."""

import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile


def connect(db):
    con = sqlite3.connect(db, isolation_level=None)
    con.execute("PRAGMA synchronous=FULL")
    return con


def publish(db, crash):
    con = connect(db)
    con.execute("BEGIN IMMEDIATE")
    con.execute("INSERT INTO facts VALUES (2, 'new')")
    if crash == "before pointer":
        os._exit(77)
    changed = con.execute("UPDATE state SET active=2 WHERE active=1").rowcount
    assert changed == 1
    con.execute("INSERT INTO receipts VALUES (2)")
    if crash == "before commit":
        os._exit(77)
    con.execute("COMMIT")
    if crash == "after commit":
        os._exit(77)


def fetch(con):
    return con.execute(
        "SELECT active, value FROM state JOIN facts ON generation=active"
    ).fetchone()


def deliver(con, start_epoch, live_decision):
    epoch, granted = con.execute("SELECT epoch, granted FROM state").fetchone()
    if live_decision != "allow" or epoch != start_epoch or not granted:
        return None
    return fetch(con)


def run():
    results = []
    with tempfile.TemporaryDirectory() as temp:
        for index, point in enumerate(
            ["before pointer", "before commit", "after commit"]
        ):
            db = Path(temp) / f"trial-{index}.db"
            con = connect(db)
            con.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE facts(generation INTEGER PRIMARY KEY, value TEXT);
                CREATE TABLE state(active INTEGER, epoch INTEGER, granted INTEGER);
                CREATE TABLE receipts(generation INTEGER PRIMARY KEY);
                INSERT INTO facts VALUES (1,'old');
                INSERT INTO state VALUES (1,1,1);
                INSERT INTO receipts VALUES (1);
            """)
            con.execute("BEGIN")
            assert fetch(con) == (1, "old")
            process = subprocess.run(
                [sys.executable, __file__, str(db), point], timeout=30
            )
            assert process.returncode == 77
            assert fetch(con) == (1, "old")
            con.execute("COMMIT")
            con.close()
            con = connect(db)
            expected = (2, "new") if point == "after commit" else (1, "old")
            assert fetch(con) == expected
            assert (
                con.execute("SELECT count(*) FROM facts").fetchone()[0] == expected[0]
            )
            assert (
                con.execute("SELECT max(generation) FROM receipts").fetchone()[0]
                == expected[0]
            )
            assert con.execute("PRAGMA integrity_check").fetchone() == ("ok",)
            assert con.execute("UPDATE state SET active=3 WHERE active=0").rowcount == 0
            results.append(dict(point=point, visible=expected[0]))
            con.close()
        con = connect(db)
        admin = connect(db)
        for _ in range(10):
            epoch = con.execute("SELECT epoch FROM state").fetchone()[0]
            assert deliver(con, epoch, "allow") == expected
            for decision in ("throttled", "timeout", "deny", "unknown"):
                assert deliver(con, epoch, decision) is None
            admin.execute("UPDATE state SET epoch=epoch+1,granted=0")
            assert deliver(con, epoch, "allow") is None
            admin.execute("UPDATE state SET epoch=epoch+1,granted=1")
            assert deliver(con, epoch, "allow") is None
        admin.close()
        con.close()
    return {
        "sqlite": sqlite3.sqlite_version,
        "writer_exits": results,
        "grant_cycles": 10,
    }


if __name__ == "__main__":
    if len(sys.argv) > 1:
        publish(*sys.argv[1:])
    else:
        print(json.dumps(run(), indent=2))
