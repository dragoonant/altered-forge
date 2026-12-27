#!/usr/bin/env python3
"""
Batch 4K 3x3 European Storybook Fantasy Card Sheet & 2K Playmat Generator for Altered Forge.
Uses Gemini Nano Banana 3 (9 cards per call, parallel workers).
"""
import base64
import concurrent.futures
import json
import os
import sys
import time
from pathlib import Path
from google import genai

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = REPO_ROOT / ".env"
PLAN_PATH = REPO_ROOT / "art" / "audition" / "gemini" / "sheets-plan.json"
PLAYMAT_MASTER = REPO_ROOT / "art" / "masters" / "tumult-atlas-playmat.png"


def load_env(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ[k.strip()] = v.strip().strip('"').strip("'")


FILLER_SCENES = [
    "Sunlit emerald mountain valley with winding river and drifting white clouds, vibrant European fantasy painting, wordless",
    "Golden sunset over dramatic sandstone cliffs and floating lantern wisps, vibrant European fantasy painting, wordless",
    "Serene azure ocean cove framed by glowing aurora mists and flowering trees, vibrant European fantasy painting, wordless",
    "Lush enchanted forest clearing with warm golden light beams and crystal pond, vibrant European fantasy painting, wordless",
    "Twilight alpine peak beneath starry teal aurora ribbons, vibrant European fantasy painting, wordless",
    "Ancient mossy stone bridge crossing a sparkling waterfall canyon, vibrant European fantasy painting, wordless",
    "Warm autumn meadow with glowing prism motes floating on a breeze, vibrant European fantasy painting, wordless",
    "Peaceful coastal lighthouse overlooking iridescent turquoise waves at dawn, vibrant European fantasy painting, wordless",
]


def build_sheet_prompt(sheet: dict) -> str:
    cards = sheet["cards"]
    style_note = (
        "Unified art style across all 9 panels: luminous modern European graphic novel and storybook fantasy illustration, "
        "clean expressive ink linework with rich painterly watercolor-and-gouache lighting, vibrant warm sunlight and crisp teal-gold accents, "
        "painterly depth, completely wordless and untitled with zero lettering anywhere."
    )
    lines = [
        "An exact, rigid, edge-to-edge 3 columns by 3 rows (3x3) grid sheet containing 9 completely separate, "
        "independent 4:3 rectangular fantasy illustrations, separated strictly by razor-thin uniform solid pitch-black (#000000) "
        "straight grid divider lines (4 pixels wide) with zero outer margin, zero padding, zero frames, zero borders, "
        "zero rounded corners, completely wordless and untitled. Every single one of the 9 panels is an exact equal "
        "one-third width by one-third height rectangle filled edge-to-edge with its own distinct subject and environment.",
        "",
        style_note,
        "",
        "Exact 9 panels (left-to-right, top-to-bottom):",
    ]
    for idx in range(9):
        row = idx // 3 + 1
        col = idx % 3 + 1
        if idx < len(cards):
            lines.append(f"Row {row} Column {col}: {cards[idx]['subject']}.")
        else:
            lines.append(f"Row {row} Column {col}: {FILLER_SCENES[idx % len(FILLER_SCENES)]}.")
    return "\n".join(lines)


def generate_sheet(sheet: dict, force: bool = False) -> dict:
    out_path = REPO_ROOT / sheet["file"]
    if out_path.exists() and out_path.stat().st_size > 200_000 and not force:
        return {"id": sheet["id"], "status": "cached"}

    prompt = build_sheet_prompt(sheet)
    client = genai.Client(http_options={"api_version": "v1beta", "timeout": 300_000})
    last_err = None
    for attempt in range(1, 4):
        t0 = time.time()
        try:
            interaction = client.interactions.create(
                model="gemini-nano-banana-3",
                input=prompt,
                response_modalities=["image"],
                generation_config={"thinking_level": "medium"},
                response_format={
                    "type": "image",
                    "aspect_ratio": sheet["aspect"],
                    "image_size": "4K",
                    "mime_type": "image/png",
                },
            )
            img = interaction.output_image
            if not img or not img.data:
                raise RuntimeError("No image returned")
            raw = base64.b64decode(img.data)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(raw)
            return {"id": sheet["id"], "status": "generated", "elapsed": round(time.time() - t0, 1), "kb": len(raw) // 1024}
        except Exception as e:
            last_err = f"{type(e).__name__}: {e}"
            print(f"[{sheet['id']}] attempt {attempt} error: {last_err}", flush=True)
            time.sleep(min(25, 6 * attempt))
    return {"id": sheet["id"], "status": "failed", "error": last_err}


def generate_playmat(force: bool = False) -> bool:
    if PLAYMAT_MASTER.exists() and PLAYMAT_MASTER.stat().st_size > 150_000 and not force:
        print("[PLAYMAT CACHED]", flush=True)
        return True
    prompt = (
        "Seamless full-bleed overhead top-down surface texture of a luxury fantasy explorer tabletop playmat filling 100 percent of the frame, "
        "deep oiled walnut wood and dark leather grain with subtle inlaid antique brass cartographic latitude arcs and compass geometry, "
        "bisected horizontally across the middle by a luminous iridescent teal-emerald and soft amethyst aurora mist horizon ribbon, "
        "gentle forest green atmospheric glow on the far left and warm mountain amber glow on the far right, "
        "rich dark calm corners for crisp readability behind cards, clean uncluttered woven surface, completely wordless and untitled, full-bleed edge-to-edge."
    )
    client = genai.Client(http_options={"api_version": "v1beta", "timeout": 300_000})
    for attempt in range(1, 4):
        try:
            t0 = time.time()
            interaction = client.interactions.create(
                model="gemini-nano-banana-3",
                input=prompt,
                response_modalities=["image"],
                generation_config={"thinking_level": "medium"},
                response_format={
                    "type": "image",
                    "aspect_ratio": "16:9",
                    "image_size": "2K",
                    "mime_type": "image/png",
                },
            )
            img = interaction.output_image
            if not img or not img.data:
                raise RuntimeError("No playmat image returned")
            PLAYMAT_MASTER.parent.mkdir(parents=True, exist_ok=True)
            PLAYMAT_MASTER.write_bytes(base64.b64decode(img.data))
            print(f"[PLAYMAT OK] {round(time.time() - t0, 1)}s", flush=True)
            return True
        except Exception as e:
            print(f"[PLAYMAT] attempt {attempt} error: {e}", flush=True)
            time.sleep(6 * attempt)
    return False


def main():
    load_env(ENV_PATH)
    if not os.environ.get("GEMINI_API_KEY"):
        print("Missing GEMINI_API_KEY in .env", file=sys.stderr)
        sys.exit(1)

    args = sys.argv[1:]
    force = "--force" in args
    only_id = args[args.index("--only") + 1] if "--only" in args else None
    workers = int(args[args.index("--workers") + 1]) if "--workers" in args else 4
    skip_playmat = "--no-playmat" in args

    if not skip_playmat and not only_id:
        generate_playmat(force=force)

    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    targets = plan["sheets"]
    if only_id:
        targets = [s for s in targets if s["id"] == only_id]

    print(f"Generating {len(targets)} 4K 3x3 sheets with {workers} parallel workers...", flush=True)
    t_start = time.time()
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(generate_sheet, s, force): s for s in targets}
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            if res["status"] == "failed":
                failed.append(res)
                print(f"[FAIL] {res['id']}: {res['error']}", flush=True)
            elif res["status"] == "cached":
                print(f"[CACHED] {res['id']}", flush=True)
            else:
                print(f"[OK] {res['id']} ({res['elapsed']}s, {res['kb']} KB)", flush=True)

    print(f"Finished in {time.time() - t_start:.1f}s ({len(targets) - len(failed)}/{len(targets)} OK).", flush=True)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
