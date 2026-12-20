-- MARK_3 local reference schema. Run foreign_keys on every connection.
PRAGMA foreign_keys = ON;

CREATE TABLE generation (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    profile_digest TEXT NOT NULL,
    analyzer_digest TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('staging','validated','published','failed')),
    PRIMARY KEY (tenant, workspace, revision)
) WITHOUT ROWID;

CREATE TABLE active_view (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    PRIMARY KEY (tenant, workspace),
    FOREIGN KEY (tenant, workspace, revision)
        REFERENCES generation (tenant, workspace, revision)
) WITHOUT ROWID;

CREATE TABLE member (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    snapshot TEXT NOT NULL,
    repository TEXT NOT NULL,
    commit_id TEXT NOT NULL,
    build_profile TEXT NOT NULL,
    coverage TEXT NOT NULL CHECK (coverage IN ('complete','partial','unavailable')),
    PRIMARY KEY (tenant, workspace, revision, snapshot),
    UNIQUE (tenant, workspace, revision, repository, commit_id, build_profile),
    FOREIGN KEY (tenant, workspace, revision)
        REFERENCES generation (tenant, workspace, revision)
) WITHOUT ROWID;

CREATE TABLE entity (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    entity_id TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    symbol_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    PRIMARY KEY (tenant, workspace, revision, entity_id),
    UNIQUE (tenant, workspace, revision, snapshot, symbol_key),
    FOREIGN KEY (tenant, workspace, revision, snapshot)
        REFERENCES member (tenant, workspace, revision, snapshot)
) WITHOUT ROWID;

CREATE TABLE evidence (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    evidence_id TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    object_key TEXT NOT NULL,
    digest TEXT NOT NULL,
    first_line INTEGER NOT NULL CHECK (first_line >= 1),
    last_line INTEGER NOT NULL CHECK (last_line >= first_line),
    producer TEXT NOT NULL,
    PRIMARY KEY (tenant, workspace, revision, evidence_id),
    FOREIGN KEY (tenant, workspace, revision, snapshot)
        REFERENCES member (tenant, workspace, revision, snapshot)
) WITHOUT ROWID;

-- A claim is one proof. Alternative proofs have different claim IDs.
CREATE TABLE claim (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    claim_id TEXT NOT NULL,
    source TEXT NOT NULL,
    relation TEXT NOT NULL,
    target TEXT,
    resolution TEXT NOT NULL CHECK (resolution IN
        ('resolved','candidate','ambiguous','unresolved','external')),
    basis TEXT NOT NULL CHECK (basis IN ('static','contract','configured','observed','attested')),
    environment TEXT NOT NULL,
    reason TEXT NOT NULL,
    primary_evidence TEXT NOT NULL,
    CHECK (target IS NOT NULL OR resolution IN ('external','unresolved')),
    PRIMARY KEY (tenant, workspace, revision, claim_id),
    FOREIGN KEY (tenant, workspace, revision, source)
        REFERENCES entity (tenant, workspace, revision, entity_id),
    FOREIGN KEY (tenant, workspace, revision, target)
        REFERENCES entity (tenant, workspace, revision, entity_id),
    FOREIGN KEY (tenant, workspace, revision, primary_evidence)
        REFERENCES evidence (tenant, workspace, revision, evidence_id)
) WITHOUT ROWID;

CREATE TABLE supporting_evidence (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    claim_id TEXT NOT NULL,
    evidence_id TEXT NOT NULL,
    PRIMARY KEY (tenant, workspace, revision, claim_id, evidence_id),
    FOREIGN KEY (tenant, workspace, revision, claim_id)
        REFERENCES claim (tenant, workspace, revision, claim_id),
    FOREIGN KEY (tenant, workspace, revision, evidence_id)
        REFERENCES evidence (tenant, workspace, revision, evidence_id)
) WITHOUT ROWID;

CREATE INDEX inbound ON claim
    (tenant, workspace, revision, target, resolution, environment, relation, source);
CREATE INDEX outbound ON claim
    (tenant, workspace, revision, source, resolution, environment, relation, target);
CREATE INDEX proof_lookup ON supporting_evidence
    (tenant, workspace, revision, evidence_id, claim_id);

CREATE TABLE publication (
    tenant TEXT NOT NULL,
    workspace TEXT NOT NULL,
    revision INTEGER NOT NULL,
    manifest_digest TEXT NOT NULL,
    published_at TEXT NOT NULL,
    PRIMARY KEY (tenant, workspace, revision),
    FOREIGN KEY (tenant, workspace, revision)
        REFERENCES generation (tenant, workspace, revision)
) WITHOUT ROWID;

CREATE TRIGGER publication_requires_validation
BEFORE INSERT ON publication
WHEN NOT EXISTS (
    SELECT 1 FROM generation
    WHERE tenant = NEW.tenant AND workspace = NEW.workspace
      AND revision = NEW.revision AND state = 'validated'
)
BEGIN
    SELECT RAISE(ABORT, 'generation has not been validated');
END;

CREATE TRIGGER active_requires_receipt
BEFORE INSERT ON active_view
WHEN NOT EXISTS (
    SELECT 1 FROM publication
    WHERE tenant = NEW.tenant AND workspace = NEW.workspace AND revision = NEW.revision
)
BEGIN
    SELECT RAISE(ABORT, 'missing publication receipt');
END;

CREATE TRIGGER active_update_guard
BEFORE UPDATE ON active_view
WHEN NEW.tenant <> OLD.tenant OR NEW.workspace <> OLD.workspace
  OR NEW.revision <= OLD.revision OR NOT EXISTS (
    SELECT 1 FROM publication
    WHERE tenant = NEW.tenant AND workspace = NEW.workspace AND revision = NEW.revision
)
BEGIN
    SELECT RAISE(ABORT, 'invalid publication transition');
END;
