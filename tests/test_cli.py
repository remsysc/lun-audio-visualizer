import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLI = str(ROOT / "bin" / "lun-visualizer")
BUMP = str(ROOT / "scripts" / "bump-version.py")


class CliAndVersioningTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.env = os.environ.copy()
        self.env["XDG_CONFIG_HOME"] = self.tmp.name

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def run_cli(self, *args: str, check: bool = True) -> subprocess.CompletedProcess:
        return subprocess.run(
            [CLI, *args],
            env=self.env,
            capture_output=True,
            text=True,
            check=check,
        )

    def config_file(self) -> Path:
        return Path(self.tmp.name) / "lun-visualizer" / "config.json"

    def test_version_reads_version_file(self) -> None:
        expected = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
        res_cmd = self.run_cli("version")
        self.assertEqual(res_cmd.stdout.strip(), f"lun-visualizer {expected}")
        res_flag = self.run_cli("--version")
        self.assertEqual(res_flag.stdout.strip(), f"lun-visualizer {expected}")

    def test_init_and_validate_v2_config(self) -> None:
        self.run_cli("init-config")
        self.assertTrue(self.config_file().is_file())
        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertEqual(cfg["configVersion"], 2)
        self.assertEqual(cfg["screen"], "auto")
        self.assertEqual(cfg["modules"]["chibi"]["enabled"], False)
        val = self.run_cli("config", "validate")
        self.assertIn("valid (configVersion=2)", val.stdout)

    def test_module_toggles_and_styles(self) -> None:
        self.run_cli("init-config")
        self.run_cli("module", "flare", "off")
        self.run_cli("module", "orb", "off")
        self.run_cli("module", "music-card", "off")
        self.run_cli("module", "bottom-bars", "off")
        self.run_cli("module", "top-bars", "off")
        self.run_cli("module", "chibi", "on")
        self.run_cli("screen", "all")
        self.run_cli("geometry", "1280x720+10+20")

        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertEqual(cfg["screen"], "all")
        self.assertEqual(cfg["geometry"], {"x": 10, "y": 20, "width": 1280, "height": 720})
        self.assertFalse(cfg["modules"]["flare"]["enabled"])
        self.assertFalse(cfg["modules"]["orb"]["enabled"])
        self.assertFalse(cfg["modules"]["musicCard"]["enabled"])
        self.assertFalse(cfg["modules"]["bottomBars"]["enabled"])
        self.assertFalse(cfg["modules"]["topBars"]["enabled"])
        self.assertTrue(cfg["modules"]["chibi"]["enabled"])

        # Setting a flare style re-enables flare
        self.run_cli("flare", "tiamat")
        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertTrue(cfg["modules"]["flare"]["enabled"])
        self.assertEqual(cfg["modules"]["flare"]["style"], "tiamat")

    def test_v1_config_migration(self) -> None:
        self.config_file().parent.mkdir(parents=True, exist_ok=True)
        v1 = {
            "image": "/tmp/test.png",
            "screen": "HDMI-A-1",
            "panels": 3,
            "flareStyle": "oshi-no-ko",
            "orbStyle": "kishin-egg",
            "particleStyle": "ofuda",
            "makaEnabled": True,
            "makaCharacter": "maka",
        }
        self.config_file().write_text(json.dumps(v1), encoding="utf-8")

        bad = self.run_cli("config", "validate", check=False)
        self.assertNotEqual(bad.returncode, 0)

        self.run_cli("config", "migrate")
        ok = self.run_cli("config", "validate")
        self.assertIn("valid (configVersion=2)", ok.stdout)

        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertEqual(cfg["configVersion"], 2)
        self.assertEqual(cfg["screen"], "HDMI-A-1")
        self.assertEqual(cfg["layout"]["panels"], 3)
        self.assertEqual(cfg["modules"]["flare"]["style"], "oshi-no-ko")
        self.assertEqual(cfg["modules"]["orb"]["style"], "kishin-egg")
        self.assertEqual(cfg["modules"]["particles"]["style"], "ofuda")
        self.assertTrue(cfg["modules"]["chibi"]["enabled"])
        self.assertEqual(cfg["modules"]["chibi"]["character"], "maka")

    def test_bump_version_dry_run(self) -> None:
        res = subprocess.run(
            ["python3", BUMP, "minor", "--dry-run"],
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertIn("dry-run: 1.0.0 -> 1.1.0", res.stdout)


if __name__ == "__main__":
    unittest.main()
