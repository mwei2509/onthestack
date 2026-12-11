#!/bin/sh
# The sample logs come from chasparos/MTGArenaLogReader, which has no license file, so they
# are downloaded for local testing only and never committed (ADR 0165).
set -e
cd "$(dirname "$0")/.."
mkdir -p fixtures
BASE=https://raw.githubusercontent.com/chasparos/MTGArenaLogReader/17bb11a46e48bf7a7c1b50d18a459cee5c09019d/src/test/resources/logs
curl -fsSL "$BASE/tabi-cat-room.log" -o fixtures/tabi-cat-room.log
curl -fsSL "$BASE/multigame.log" -o fixtures/multigame.log
python3 -I python/make_stub_carddb.py fixtures/stub.mtga fixtures/*.log
