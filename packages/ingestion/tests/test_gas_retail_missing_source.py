import copy
import hashlib
import json
import sqlite3

import pytest
from electricity_map_ingestion.gas_retail import Evidence, ingest, main
from electricity_map_ingestion.gas_retail_store import revision_id
from test_gas_retail_yearly import reviewed

PDF = b"%PDF-1.4\nsynthetic report\n%%EOF\n"
PAGE = b"<!DOCTYPE html><html>synthetic page</html>"


def source(source_id, file_name, media_type, body):
    return {
        "source_id": source_id,
        "url": f"https://www.cnmc.es/{file_name}",
        "title": "Synthetic source only",
        "publisher": "CNMC",
        "published_on": None,
        "retrieved_on": "2026-10-29",
        "sha256": hashlib.sha256(body).hexdigest(),
        "file_name": file_name,
        "media_type": media_type,
        "byte_size": len(body),
        "page_count": 2 if media_type == "pdf" else 0,
        "reuse_status": "review_pending",
        "notes": "Synthetic fixture, no real source data.",
    }


def with_sources() -> dict:
    data = reviewed()
    data["sources"] = [
        source("synthetic", "synthetic.pdf", "pdf", PDF),
        source("synthetic-page", "page.html", "html", PAGE),
    ]
    return data


class Workspace:
    def __init__(self, root, monkeypatch, capsys):
        self.root, self.monkeypatch, self.capsys = root, monkeypatch, capsys
        self.sources = root / "sources"
        self.sources.mkdir()
        (self.sources / "synthetic.pdf").write_bytes(PDF)
        self.database = root / "gas.sqlite"
        self.base = self.write("base.json", with_sources())
        self.base_load_id = revision_id(Evidence.model_validate(with_sources()))

    def write(self, name, data):
        path = self.root / name
        path.write_text(json.dumps(data))
        return path

    def run(self, data, *options):
        arguments = [
            "ingest-gas-retail",
            "--evidence",
            str(self.write("evidence.json", data)),
            "--sources-dir",
            str(self.sources),
            "--database",
            str(self.database),
            *options,
        ]
        self.monkeypatch.setattr("sys.argv", arguments)
        main()
        return json.loads(self.capsys.readouterr().out)

    def naming(self, source_id="synthetic-page", base_load_id=None, base_file=True):
        options = ["--missing-source", source_id, "--base-load-id", base_load_id or self.base_load_id]
        return [*options, "--base-evidence", str(self.base)] if base_file else options

    def rows(self):
        if not self.database.exists():
            return None
        with sqlite3.connect(self.database) as connection:
            return list(connection.iterdump())


@pytest.fixture
def workspace(tmp_path, monkeypatch, capsys):
    return Workspace(tmp_path, monkeypatch, capsys)


def unchecked_records(database, load_id):
    with sqlite3.connect(database) as connection:
        rows = connection.execute(
            "SELECT payload_json FROM gas_retail_review_records WHERE load_id=?", (load_id,)
        ).fetchall()
    return [json.loads(row[0]) for row in rows]


def test_missing_source_is_rejected_without_the_option(workspace):
    with pytest.raises(FileNotFoundError):
        workspace.run(with_sources())
    assert workspace.rows() is None


def test_named_missing_source_identical_to_base_file_is_accepted_and_recorded(workspace):
    plain_load_id = revision_id(Evidence.model_validate(with_sources()))
    result = workspace.run(with_sources(), *workspace.naming())
    assert result["unchecked_sources"] == ["synthetic-page"] and result["load_id"] != plain_load_id
    (record,) = unchecked_records(workspace.database, result["load_id"])
    assert record["source_id"] == "synthetic-page" and record["base_load_id"] == workspace.base_load_id
    assert "not checked again" in record["note"]
    imported = workspace.rows()
    assert workspace.run(with_sources(), *workspace.naming())["load_id"] == result["load_id"]
    assert workspace.rows() == imported


def test_base_revision_can_come_from_the_target_database(workspace):
    ingest(Evidence.model_validate(with_sources()), workspace.database)
    before = workspace.rows()
    dry_run = workspace.run(with_sources(), *workspace.naming(base_file=False), "--dry-run")
    assert workspace.rows() == before
    result = workspace.run(with_sources(), *workspace.naming(base_file=False))
    assert result["load_id"] == dry_run["load_id"] != workspace.base_load_id


def test_present_named_source_is_checked_and_not_recorded(workspace):
    (workspace.sources / "page.html").write_bytes(PAGE)
    result = workspace.run(with_sources(), *workspace.naming())
    assert result["unchecked_sources"] == [] and result["load_id"] == workspace.base_load_id


@pytest.mark.parametrize(
    "field,value",
    [("sha256", "b" * 64), ("byte_size", 1), ("title", "Changed"), ("retrieved_on", "2026-12-25")],
)
def test_changed_record_is_rejected(workspace, field, value):
    ingest(Evidence.model_validate(with_sources()), workspace.database)
    before = workspace.rows()
    data = with_sources()
    data["sources"][1][field] = value
    for options in (workspace.naming(), workspace.naming(base_file=False)):
        with pytest.raises(ValueError, match="identical"):
            workspace.run(data, *options)
    assert workspace.rows() == before


def test_missing_source_that_was_not_named_is_rejected(workspace):
    ingest(Evidence.model_validate(with_sources()), workspace.database)
    before = workspace.rows()
    (workspace.sources / "synthetic.pdf").unlink()
    with pytest.raises(FileNotFoundError):
        workspace.run(with_sources(), *workspace.naming())
    assert workspace.rows() == before


@pytest.mark.parametrize("source_id", ["synthetic-new", "unknown-source"])
def test_source_absent_from_base_is_rejected(workspace, source_id):
    ingest(Evidence.model_validate(with_sources()), workspace.database)
    before = workspace.rows()
    data = with_sources()
    data["sources"].append(source("synthetic-new", "new.html", "html", PAGE))
    with pytest.raises(ValueError, match="identical"):
        workspace.run(data, *workspace.naming(source_id))
    assert workspace.rows() == before


@pytest.mark.parametrize("content", [PAGE + b" ", PAGE.replace(b"page", b"gape"), "symlink"])
def test_present_but_wrong_file_is_rejected(workspace, content):
    ingest(Evidence.model_validate(with_sources()), workspace.database)
    before = workspace.rows()
    path = workspace.sources / "page.html"
    if content == "symlink":
        path.symlink_to(workspace.sources / "absent.html")
    else:
        path.write_bytes(content)
    with pytest.raises(ValueError, match="Source"):
        workspace.run(with_sources(), *workspace.naming())
    assert workspace.rows() == before


def test_base_must_match_its_load_id(workspace):
    changed = copy.deepcopy(with_sources())
    changed["sources"][1]["title"] = "Changed"
    workspace.base = workspace.write("base.json", changed)
    with pytest.raises(ValueError, match="load_id"):
        workspace.run(changed, *workspace.naming())
    with pytest.raises(ValueError, match="not in the target database"):
        workspace.run(with_sources(), *workspace.naming(base_file=False))
    assert workspace.rows() is None


@pytest.mark.parametrize(
    "options",
    [["--missing-source", "synthetic-page"], ["--base-load-id", "a" * 64], ["--base-evidence", "base.json"]],
)
def test_options_are_only_accepted_together(workspace, options):
    with pytest.raises(SystemExit):
        workspace.run(with_sources(), *options)
    assert workspace.rows() is None
