"""Données de démonstration : catalogue de 15 smartphones + 90 jours de ventes.

Usage :
    python seed.py            # remplit uniquement les collections vides
    python seed.py --reset    # efface produits, ventes et compteurs puis recharge tout
"""
import json
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.db import counters, ensure_indexes, products, sales

CUSTOMERS = ["", "", "", "Karim B.", "Amina S.", "Yacine M.", "Sofia L.", "Nadir H.", "Lina K.", "Walid R.", "Meriem D."]


def seed_products() -> None:
    data = json.loads((Path(__file__).parent / "data" / "products.json").read_text(encoding="utf-8"))
    now = datetime.now(timezone.utc)
    for p in data:
        p["created_at"] = p["updated_at"] = now
    products.insert_many(data)
    print(f"✓ {len(data)} téléphones ajoutés")


def seed_sales(days: int = 90) -> None:
    rnd = random.Random(42)
    catalog = list(products.find())
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    docs, seq = [], 0
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        busy = 1.4 if day.weekday() in (4, 5) else 1.0
        trend = 0.8 + 0.4 * (days - offset) / days  # activité en légère croissance
        for _ in range(int(rnd.choice([0, 1, 1, 2, 2, 3, 4]) * busy * trend + 0.5)):
            lines = []
            for _ in range(rnd.choice([1, 1, 1, 2])):
                p = rnd.choice(catalog)
                v = rnd.choice(p["variants"])
                lines.append(
                    {
                        "product_id": str(p["_id"]),
                        "name": p["name"],
                        "brand": p["brand"],
                        "color": v["color"],
                        "storage": v["storage"],
                        "quantity": rnd.choice([1, 1, 1, 2]),
                        "unit_price": p["price"],
                        "unit_cost": p.get("cost", 0),
                    }
                )
            seq += 1
            docs.append(
                {
                    "number": f"V-{seq:05d}",
                    "items": lines,
                    "items_count": sum(l["quantity"] for l in lines),
                    "total": round(sum(l["unit_price"] * l["quantity"] for l in lines), 2),
                    "profit": round(sum((l["unit_price"] - l["unit_cost"]) * l["quantity"] for l in lines), 2),
                    "customer_name": rnd.choice(CUSTOMERS),
                    "payment_method": rnd.choices(["cash", "card", "transfer"], [5, 4, 1])[0],
                    "note": "",
                    "status": "cancelled" if rnd.random() < 0.03 else "completed",
                    "seller": "admin",
                    "created_at": day + timedelta(hours=rnd.randint(9, 19), minutes=rnd.randint(0, 59)),
                }
            )
    if docs:
        sales.insert_many(docs)
        counters.update_one({"_id": "sales"}, {"$set": {"seq": seq}}, upsert=True)
    print(f"✓ {len(docs)} ventes de démonstration ajoutées")


if __name__ == "__main__":
    if "--reset" in sys.argv:
        for col in (products, sales, counters):
            col.delete_many({})
        print("✓ Base réinitialisée")
    ensure_indexes()
    if products.count_documents({}) == 0:
        seed_products()
    if sales.count_documents({}) == 0:
        seed_sales()
    print("Terminé.")
