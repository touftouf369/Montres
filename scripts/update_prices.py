"""Ajoute le prix du jour de chaque montre à data/prices.json.

Une requête par boutique Shopify (catalogue products.json), une par page Meranom,
plus le taux USD de la BCE. Une source qui échoue est ignorée ce jour-là :
aucun prix n'est jamais inventé.
"""
import datetime, json, re, sys, time, urllib.request
from zoneinfo import ZoneInfo

PATH = "data/prices.json"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
MAX_POINTS = 400


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "ignore")


def shopify_catalog(host):
    items, page = {}, 1
    while page < 20:
        data = json.loads(get(f"https://{host}/products.json?limit=250&page={page}"))
        prods = data.get("products", [])
        if not prods:
            break
        for p in prods:
            items[p["handle"]] = p
        page += 1
        time.sleep(1)
    return items


def main():
    db = json.load(open(PATH))
    day = datetime.datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
    changed, skipped, moves = 0, [], []

    try:
        m = re.search(r"currency='USD' rate='([\d.]+)'", get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"))
        if m and (not db["fx"] or db["fx"][-1][0] != day):
            db["fx"].append([day, float(m.group(1))])
            db["fx"] = db["fx"][-MAX_POINTS:]
    except Exception as e:
        print("BCE indisponible :", e)

    catalogs = {}
    for wid, doc in db["prices"].items():
        if doc["pts"] and doc["pts"][-1][0] == day:
            continue
        kind, rest = doc["track"].split(":", 1)
        try:
            if kind == "shopify":
                host, handle = rest.split("/", 1)
                if host not in catalogs:
                    try:
                        catalogs[host] = shopify_catalog(host)
                    except Exception as e:
                        print(f"{host} indisponible : {e}")
                        catalogs[host] = None
                cat = catalogs[host]
                if cat is None or handle not in cat:
                    skipped.append(wid)
                    continue
                v = cat[handle]["variants"][0]
                price = float(v["price"])
                ref = float(v["compare_at_price"]) if v.get("compare_at_price") else None
                avail = bool(v.get("available", True))
            else:
                page = get(rest)
                pm = re.search(r'itemprop="price" content="([\d.]+)"', page)
                if not pm:
                    skipped.append(wid)
                    continue
                price = float(pm.group(1))
                om = re.search(r'class="price-old">\$([\d.,]+)', page)
                ref = float(om.group(1).replace(",", "")) if om else None
                avail = True
                time.sleep(1)
        except Exception as e:
            print(f"{wid} : {e}")
            skipped.append(wid)
            continue
        if doc["pts"] and doc["pts"][-1][1] != price:
            moves.append(f"{wid} {doc['pts'][-1][1]} -> {price}")
        doc["pts"].append([day, price, ref, avail])
        doc["pts"] = doc["pts"][-MAX_POINTS:]
        changed += 1

    json.dump(db, open(PATH, "w"), indent=1)
    print(f"{day} : {changed} montres mises à jour, {len(skipped)} ignorées")
    for m in moves:
        print("  prix modifié :", m)
    if skipped:
        print("  ignorées :", ", ".join(skipped))


if __name__ == "__main__":
    sys.exit(main())
