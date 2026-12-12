"""Build a stub Arena card database with placeholder names ("Card 94886") for the fixture logs.

Usage: python3 -I make_stub_carddb.py OUT.mtga LOG...
"""
import re
import sqlite3
import sys
from pathlib import Path

out, logs = Path(sys.argv[1]), sys.argv[2:]
ids = set()
for p in logs:
    ids |= {int(m) for m in re.findall(r'"grpId":\s*(\d+)', Path(p).read_text(errors="ignore"))}
out.unlink(missing_ok=True)
con = sqlite3.connect(out)
con.execute("CREATE TABLE Cards (GrpId INTEGER, TitleId INTEGER, Types TEXT, AbilityIds TEXT, "
            "ExpansionCode TEXT, CollectorNumber TEXT, Rarity INTEGER, IsToken INTEGER)")
con.execute("CREATE TABLE Localizations_enUS (LocId INTEGER, Loc TEXT, Formatted INTEGER)")
for i in sorted(ids):
    con.execute("INSERT INTO Cards VALUES (?,?,?,?,?,?,?,?)", (i, i, "", "", "TST", str(i), 2, 0))
    con.execute("INSERT INTO Localizations_enUS VALUES (?,?,1)", (i, f"Card {i}"))
con.commit()
print(f"{len(ids)} grpIds -> {out}")
