"""Where the downloads and half-finished pictures live, and where the game's own pictures go."""

import os

WORK = os.path.join(os.path.abspath(os.environ.get("ARENA_WORK", "arena-work")), "")
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/render/arena/assets/")
OUT = os.environ.get("ARENA_OUT") or ASSETS
