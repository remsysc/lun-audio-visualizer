import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from lib.lun_visualizer.cli import CliContext, RunResult, dispatch
from lib.lun_visualizer.config import validate_v2_config

CLI = str(ROOT / "bin" / "lun-visualizer")
BUMP = str(ROOT / "scripts" / "bump-version.py")


class FakeRunner:
    def __init__(self, handler) -> None:
        self.handler = handler
        self.calls: list[list[str]] = []

    def __call__(self, cmd) -> RunResult:
        argv = list(cmd)
        self.calls.append(argv)
        return self.handler(argv)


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

    def run_in_process(self, args: list[str], runner=None) -> tuple[int, str, str]:
        out = io.StringIO()
        err = io.StringIO()
        ctx = CliContext(
            root=ROOT,
            env=self.env,
            runner=runner if runner is not None else FakeRunner(lambda _: RunResult(0)),
            stdout=out,
            stderr=err,
        )
        code = dispatch(args, ctx)
        return code, out.getvalue(), err.getvalue()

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
        self.assertNotIn("chibi", cfg["modules"])
        val = self.run_cli("config", "validate")
        self.assertIn("valid (configVersion=2)", val.stdout)

    def test_schema_driven_validation_catches_strict_schema_errors(self) -> None:
        bad = {
            "configVersion": 2,
            "unknownTopKey": True,
            "wallpaper": {"source": "custom", "imageDir": ""},
            "modules": {
                "flare": {"enabled": "yes", "style": "sun", "position": [1.5, -0.2]},
            },
        }
        errors = validate_v2_config(bad)
        joined = "\n".join(errors)
        self.assertIn("unknownTopKey", joined)
        self.assertIn("wallpaper.imageDir", joined)
        self.assertIn("modules.flare.enabled", joined)
        self.assertIn("modules.flare.position[0]", joined)
        self.assertIn("modules.flare.position[1]", joined)

    def test_module_toggles_and_styles(self) -> None:
        self.run_cli("init-config")
        self.run_cli("module", "flare", "off")
        self.run_cli("module", "orb", "off")
        self.run_cli("module", "music-card", "off")
        self.run_cli("module", "bottom-bars", "off")
        self.run_cli("module", "top-bars", "off")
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

        # Setting a flare style re-enables flare
        self.run_cli("flare", "tiamat")
        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertTrue(cfg["modules"]["flare"]["enabled"])
        self.assertEqual(cfg["modules"]["flare"]["style"], "tiamat")

        # Cycling styles wraps and re-enables each module
        code, out, _ = self.run_in_process(["orb-next"])
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), "modules.orb.style=soul-evans")
        code, out, _ = self.run_in_process(["particles-next"])
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), "modules.particles.style=mini-souls")

    def test_v1_config_migration(self) -> None:
        self.config_file().parent.mkdir(parents=True, exist_ok=True)
        v1 = {
            "image": "/tmp/test.png",
            "screen": "HDMI-A-1",
            "panels": 3,
            "flareStyle": "oshi-no-ko",
            "orbStyle": "kishin-egg",
            "particleStyle": "ofuda",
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

    def test_lifecycle_commands_via_process_seam(self) -> None:
        running = []

        def fake_qs(cmd: list[str]) -> RunResult:
            if cmd[:2] == ["qs", "list"]:
                return RunResult(0, stdout=json.dumps(running))
            if cmd[:2] == ["qs", "-p"]:
                running.append({"id": "abc", "pid": 4242})
                return RunResult(0)
            if cmd[:2] == ["qs", "kill"]:
                running.clear()
                return RunResult(0)
            return RunResult(1, stderr="unexpected command")

        runner = FakeRunner(fake_qs)

        code, out, _ = self.run_in_process(["status"], runner=runner)
        self.assertEqual((code, out.strip()), (0, "stopped"))

        code, out, _ = self.run_in_process(["start"], runner=runner)
        self.assertEqual((code, out.strip()), (0, "started lun-visualizer"))

        code, out, _ = self.run_in_process(["status"], runner=runner)
        self.assertEqual((code, out.strip()), (0, "running (id=abc, pid=4242)"))

        code, out, _ = self.run_in_process(["toggle"], runner=runner)
        self.assertEqual((code, out.strip()), (0, "stopped lun-visualizer"))

        code, out, _ = self.run_in_process(["toggle"], runner=runner)
        self.assertEqual((code, out.strip()), (0, "started lun-visualizer"))

    def test_wallpaper_next_set_image_pick_and_xdg_default_detection(self) -> None:
        walls = Path(self.tmp.name) / "walls"
        walls.mkdir()
        img_a = walls / "a.png"
        img_b = walls / "b.jpg"
        img_a.write_bytes(b"png")
        img_b.write_bytes(b"jpg")

        ii_cfg = Path(self.tmp.name) / "illogical-impulse" / "config.json"
        ii_cfg.parent.mkdir(parents=True, exist_ok=True)
        ii_cfg.write_text(json.dumps({"background": {"wallpaperPath": str(img_b)}}), encoding="utf-8")

        code, _, _ = self.run_in_process(["init-config"])
        self.assertEqual(code, 0)
        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertEqual(cfg["wallpaper"]["image"], str(img_b.resolve()))

        cfg["wallpaper"]["imageDir"] = str(walls)
        self.config_file().write_text(json.dumps(cfg), encoding="utf-8")

        code, out, _ = self.run_in_process(["next"])
        self.assertEqual((code, out.strip()), (0, str(img_a.resolve())))

        code, out, _ = self.run_in_process(["wallpaper", "toggle"])
        self.assertEqual((code, out.strip()), (0, "wallpaper.source=system"))

        picker = FakeRunner(lambda cmd: RunResult(0, stdout=f"{img_b}\n") if cmd[0] == "zenity" else RunResult(0))
        code, out, _ = self.run_in_process(["pick"], runner=picker)
        self.assertEqual((code, out.strip()), (0, str(img_b.resolve())))
        cfg = json.loads(self.config_file().read_text(encoding="utf-8"))
        self.assertEqual(cfg["wallpaper"]["source"], "custom")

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
