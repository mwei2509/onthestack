"""Print each Arena card's name, cost, power, toughness and rules text as JSON.

Usage: python3 -I card_metadata.py EXTRACTOR_PATH CARDDB_PATH
"""
import importlib.util
import json
import sys
from pathlib import Path

extractor_path, carddb = Path(sys.argv[1]), Path(sys.argv[2])
spec = importlib.util.spec_from_file_location("mtga_extract_games", extractor_path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

cards = []
for grp_id, info in module.load_grp_id_to_metadata(carddb).items():
    cards.append({
        "grpId": int(grp_id),
        "name": info.get("name") or "",
        "manaCost": info.get("mana_cost") or "",
        "power": info.get("power"),
        "toughness": info.get("toughness"),
        "abilityTexts": [t for t in info.get("ability_texts") or [] if t],
    })
json.dump(cards, sys.stdout)
