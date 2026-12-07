#!/usr/bin/env python3
"""Re-fetch freedns.my's public registered-name list (domains.php, all
pages) and rebuild data/freedns-domains.json.

Used by the weekly GitHub workflow before each scan, and locally by hand:
    python3 scanner/fetch_freedns.py

Some registered names publish no DNS records and answer NXDOMAIN although
they are NOT free (e.g. club.kz.ci). The scanner excludes every short
(2-4 letter a-z) label from this list from the "free" results.
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "freedns-domains.json"
BASE = "https://freedns.my/domains.php?q=&zone=&letter=ALL&page=%d"


def fetch(url, attempts=3):
    last_err = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "cf-radar/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            last_err = e
            if attempt < attempts - 1:
                time.sleep(1.5 * (attempt + 1))
    raise last_err


def main():
    names = set()
    page = 1
    while True:
        html = fetch(BASE % page)
        rows = re.findall(r"<tr>\s*<td>([^<]+)</td>\s*<td>([^<]+)</td>", html)
        if not rows:
            break
        for dom, _zone in rows:
            dom = dom.strip()
            if re.fullmatch(r"[a-z0-9\-]+(\.[a-z0-9\-]+)+", dom):
                names.add(dom)
        m = re.search(r"page \d+ of (\d+)", html)
        total = int(m.group(1)) if m else page
        print(f"page {page}/{total}: {len(rows)} rows, {len(names)} unique so far")
        if page >= total:
            break
        page += 1

    if not names:
        print("ERROR: fetched 0 names; keeping existing output untouched", file=sys.stderr)
        sys.exit(1)

    per_zone = {}
    for n in sorted(names):
        label, zone = n.split(".", 1)
        per_zone.setdefault(zone, []).append(label)
    short = {
        z: sorted({lab for lab in labels if re.fullmatch(r"[a-z]{2,4}", lab)})
        for z, labels in per_zone.items()
    }
    OUT.write_text(json.dumps(
        {"all": sorted(names),
         "per_zone": {z: sorted(v) for z, v in per_zone.items()},
         "short_labels": short}, indent=1))
    print(f"wrote {OUT}: {len(names)} names, short labels:",
          {z: len(v) for z, v in sorted(short.items())})


if __name__ == "__main__":
    main()
