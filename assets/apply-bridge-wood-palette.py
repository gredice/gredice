import argparse
import sys
from pathlib import Path

import bpy


ASSETS_DIR = Path(__file__).resolve().parent / "game-assets"
sys.path.insert(0, str(ASSETS_DIR.parent / "scripts"))
import party_style  # noqa: E402


def parse_args():
    parser = argparse.ArgumentParser(
        description="Apply the shared wood profiles to timber props.",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Report palette drift without saving Blender files.",
    )
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return parser.parse_args(argv)


def main():
    args = parse_args()
    has_drift = False
    for asset in party_style.TIMBER_MATERIALS:
        path = ASSETS_DIR / f"{asset}.blend"
        bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False)
        drift = party_style.apply_timber_palette(asset, check_only=args.check)
        if drift:
            has_drift = True
            if not args.check:
                bpy.context.preferences.filepaths.save_version = 0
                bpy.ops.wm.save_mainfile(filepath=str(path))
        status = "drift" if drift else "ok"
        print(f"WOOD_PALETTE {status}: {asset}: {', '.join(drift)}")

    if args.check and has_drift:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
