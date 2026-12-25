import json
from pathlib import Path

CONFIG_FILE = Path(__file__).resolve().parents[3] / "kanvas-flow.json"


def test_committed_kanvas_flow_config_cannot_stop_the_dispatcher():
    config = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))

    assert set(config) == {"base_branch", "parallel", "max_loops"}
    assert config["base_branch"] == "origin/main"
    for limit in (config["parallel"], config["max_loops"]):
        assert type(limit) is int
        assert limit >= 1
