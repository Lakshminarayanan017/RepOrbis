"""Validate MARK_3 design examples against SQLite and the OpenAPI contract."""

from pathlib import Path
import json
import sqlite3
import unittest

import yaml
from jsonschema import Draft202012Validator
from openapi_spec_validator import validate

DESIGN = Path(__file__).resolve().parents[2] / "docs" / "mark-3"
API = yaml.safe_load((DESIGN / "openapi.yaml").read_text(encoding="utf8"))
SQL = (DESIGN / "reference.sql").read_text(encoding="utf8")
EXAMPLE = json.loads(
    Path(__file__).with_name("example.json").read_text(encoding="utf8")
)


def schema(name):
    return Draft202012Validator(
        {
            "components": API["components"],
            "$ref": "#/components/schemas/" + name,
        }
    )


def check_page(request, page):
    schema("ImpactRequest").validate(request)
    schema("ImpactPage").validate(page)
    if page["generation"] != request["generation"]:
        raise ValueError("mixed generations")
    if page["requestedCrossings"] != request["maxCrossings"]:
        raise ValueError("changed limit")
    if page["reachedCrossings"] > request["maxCrossings"]:
        raise ValueError("excessive depth")
    if len(page["findings"]) > request["pageSize"]:
        raise ValueError("oversized page")
    for finding in page["findings"]:
        current = finding["consumer"]
        for step in finding["path"]:
            if current != step["source"]:
                raise ValueError("disconnected path")
            current = step["target"]
        if current != request["target"]:
            raise ValueError("wrong destination")


class ContractTests(unittest.TestCase):
    def test_openapi(self):
        validate(API)

    def test_example(self):
        check_page(EXAMPLE["request"], EXAMPLE["page"])
        for record in EXAMPLE["evidence"]:
            schema("Evidence").validate(record)
            self.assertLessEqual(record["firstLine"], record["lastLine"])

    def test_unsubstantiated_exposure(self):
        finding = EXAMPLE["page"]["findings"][0]
        self.assertFalse(schema("Finding").is_valid({**finding, "exposure": "running"}))

    def test_coverage(self):
        page = EXAMPLE["page"]
        for bad in [
            {"coverage": "complete"},
            {"reasons": []},
            {"reasons": ["page"]},
            {"cursor": "unexpected"},
            {"scope": "global"},
        ]:
            self.assertFalse(schema("ImpactPage").is_valid({**page, **bad}))
        clean = dict(page)
        clean.pop("ambiguousEvidence")
        self.assertFalse(schema("ImpactPage").is_valid(clean))
        self.assertFalse(schema("ImpactPage").is_valid({**clean, "reasons": ["page"]}))
        schema("ImpactPage").validate({**clean, "reasons": ["page"], "cursor": "next"})
        schema("ImpactPage").validate({**clean, "coverage": "complete", "reasons": []})

    def test_citations(self):
        evidence = {row["id"]: row for row in EXAMPLE["evidence"]}
        page = EXAMPLE["page"]
        cited = set(page["ambiguousEvidence"])
        for finding in page["findings"]:
            for step in finding["path"]:
                cited.update(step["evidence"])
        self.assertEqual(cited, set(evidence))
        for row in evidence.values():
            self.assertEqual(len(row["excerpt"].splitlines()), row["lastLine"] - row["firstLine"] + 1)

    def test_limits_and_identity(self):
        request = EXAMPLE["request"]
        for bad in [{"pageSize": 101}, {"maxCrossings": -1}, {"tenant": "other"}]:
            self.assertFalse(schema("ImpactRequest").is_valid({**request, **bad}))
        for bad in [{"generation": "other"}, {"reachedCrossings": 4}]:
            with self.assertRaises(ValueError):
                check_page(request, {**EXAMPLE["page"], **bad})

    def test_disconnected_path(self):
        page = EXAMPLE["page"]
        bad = {**page["findings"][0], "consumer": "other"}
        with self.assertRaises(ValueError):
            check_page(EXAMPLE["request"], {**page, "findings": [bad]})


class StorageTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript(SQL)
        self.assertEqual(self.db.execute("PRAGMA foreign_keys").fetchone()[0], 1)
        for tenant, revision in [("a", 1), ("a", 2), ("b", 1)]:
            self.db.execute(
                "INSERT INTO generation VALUES (?, 'shop', ?, 'profile', 'engine','staging')",
                (tenant, revision),
            )
        for record in EXAMPLE["evidence"]:
            self.db.execute(
                "INSERT INTO member VALUES ('a','shop',1,?,?,?,'default','complete')",
                (record["repository"], record["repository"], record["commit"]),
            )
            self.db.execute(
                "INSERT INTO evidence VALUES ('a','shop',1,?,?,?,'fixture',?,?,'reader')",
                (
                    record["id"],
                    record["repository"],
                    record["path"],
                    record["firstLine"],
                    record["lastLine"],
                ),
            )
        for symbol, repo in [
            ("checkout", "web"),
            ("pay", "web"),
            ("amount", "payments"),
            ("legacy", "web"),
        ]:
            self.db.execute(
                "INSERT INTO entity VALUES ('a','shop',1,?,?,?,'symbol',?)",
                (symbol, repo, symbol, symbol),
            )
        for step in EXAMPLE["page"]["findings"][0]["path"]:
            self.db.execute(
                "INSERT INTO claim VALUES ('a','shop',1,?,?,?,?,'resolved',?,'prod','fixture',?)",
                (
                    step["source"],
                    step["source"],
                    step["relation"],
                    step["target"],
                    step["basis"],
                    step["evidence"][0],
                ),
            )
            for item in step["evidence"][1:]:
                self.db.execute(
                    "INSERT INTO supporting_evidence VALUES ('a','shop',1,?,?)",
                    (step["source"], item),
                )
        self.db.execute("""INSERT INTO claim VALUES
            ('a','shop',1,'other','legacy','READS_FIELD','amount','candidate',
             'contract','prod','same name','client')""")
        self.db.commit()

    def test_scoped_reverse_impact(self):
        rows = self.db.execute("""
          WITH RECURSIVE upstream(id) AS (
            VALUES ('amount')
            UNION
            SELECT c.source FROM claim c JOIN upstream u ON c.target=u.id
            WHERE c.tenant='a' AND c.workspace='shop' AND c.revision=1
              AND c.environment='prod' AND c.resolution='resolved'
          )
          SELECT id FROM upstream WHERE id <> 'amount' ORDER BY id
        """).fetchall()
        self.assertEqual(rows, [("checkout",), ("pay",)])
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM supporting_evidence").fetchone()[0], 1
        )

    def test_missing_or_mixed_proof(self):
        for tenant, revision in [("b", 1), ("a", 2)]:
            self.db.execute(
                "INSERT INTO member VALUES (?,'shop',?,'web','web','x','default','complete')",
                (tenant, revision),
            )
            self.db.execute(
                "INSERT INTO entity VALUES (?,'shop',?,'pay','web','pay','symbol','pay')",
                (tenant, revision),
            )
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute(
                    """INSERT INTO claim VALUES
                    (?,'shop',?,'c','pay','CALLS','pay','resolved','static','prod','bad','client')""",
                    (tenant, revision),
                )

    def test_target_required(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE claim SET target=NULL WHERE claim_id='pay'")

    def test_invalid_range(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE evidence SET last_line=0")

    def test_publication(self):
        receipt = "INSERT INTO publication VALUES ('a','shop',1,'manifest','2026-12-20T00:00:00Z')"
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(receipt)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO active_view VALUES ('a','shop',1)")
        with self.db:
            self.db.execute(
                "UPDATE generation SET state='validated' WHERE tenant='a' AND revision=1"
            )
            self.db.execute(receipt)
            self.db.execute("INSERT INTO active_view VALUES ('a','shop',1)")
            self.db.execute(
                "UPDATE generation SET state='published' WHERE tenant='a' AND revision=1"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE active_view SET revision=2")
        self.assertEqual(
            self.db.execute("SELECT revision FROM active_view").fetchone()[0], 1
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
