"""Print each Arena card's name, cost, power, toughness, loyalty and rules text as JSON.

Usage: python3 -I card_metadata.py EXTRACTOR_PATH CARDDB_PATH
"""
import importlib.util
import json
import sqlite3
import sys
from pathlib import Path

PLANESWALKER = 8

extractor_path, carddb = Path(sys.argv[1]), Path(sys.argv[2])
spec = importlib.util.spec_from_file_location("mtga_extract_games", extractor_path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def columns(con, table):
    return {row[1] for row in con.execute(f"PRAGMA table_info({table})")}


# The parser's loader drops loyalty costs, so read them, and each card's ability order,
# straight from the database. A planeswalker's starting loyalty is in its Toughness column.
con = sqlite3.connect(f"file:{carddb}?mode=ro", uri=True)
tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
ability_ids_by_grp = {}
if "Cards" in tables:
    for grp_id, ability_ids in con.execute("SELECT GrpId, AbilityIds FROM Cards"):
        ability_ids_by_grp[int(grp_id)] = module.parse_carddb_int_list(ability_ids)
loyalty_costs = {}
if "Abilities" in tables and "LoyaltyCost" in columns(con, "Abilities"):
    for ability_id, cost in con.execute("SELECT Id, LoyaltyCost FROM Abilities WHERE LoyaltyCost IS NOT NULL AND LoyaltyCost != ''"):
        loyalty_costs[int(ability_id)] = str(cost)
con.close()
ability_texts = module.load_ability_texts(carddb)

cards = []
for grp_id, info in module.load_grp_id_to_metadata(carddb).items():
    texts = []
    for ability_id in ability_ids_by_grp.get(int(grp_id), []):
        text = ability_texts.get(ability_id)
        if not text:
            continue
        cost = loyalty_costs.get(ability_id)
        if cost is not None:
            text = f"{'+' if cost[0].isdigit() and cost != '0' else ''}{cost}: {text}"
        texts.append(text)
    if not texts:
        texts = [t for t in info.get("ability_texts") or [] if t]
    walker = PLANESWALKER in (info.get("type_numbers") or set())
    cards.append({
        "grpId": int(grp_id),
        "name": info.get("name") or "",
        "manaCost": info.get("mana_cost") or "",
        "power": None if walker else info.get("power"),
        "toughness": None if walker else info.get("toughness"),
        "loyalty": info.get("toughness") if walker else None,
        "abilityTexts": texts,
    })
json.dump(cards, sys.stdout)
