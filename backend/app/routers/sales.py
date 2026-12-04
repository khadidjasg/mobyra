import csv
import io
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pymongo import ReturnDocument

from ..db import counters, oid, products, sales, ser
from ..events import record_sale_event
from ..schemas import SaleIn
from ..security import require_admin

router = APIRouter(prefix="/api/sales", tags=["sales"])

PAYMENT_LABELS = {"cash": "Espèces", "card": "Carte", "transfer": "Virement"}


def next_number() -> str:
    c = counters.find_one_and_update(
        {"_id": "sales"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER
    )
    return f"V-{c['seq']:05d}"


def rollback(done: list) -> None:
    for pid, color, storage, qty in done:
        products.update_one(
            {"_id": pid, "variants": {"$elemMatch": {"color": color, "storage": storage}}},
            {"$inc": {"variants.$.stock": qty}},
        )


def parse_day(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        raise HTTPException(status_code=400, detail="Date invalide (format AAAA-MM-JJ)")


def build_query(start, end, q, status) -> dict:
    query: dict = {}
    s, e = parse_day(start), parse_day(end)
    if s or e:
        rng: dict = {}
        if s:
            rng["$gte"] = s
        if e:
            rng["$lt"] = e + timedelta(days=1)
        query["created_at"] = rng
    if status in ("completed", "cancelled"):
        query["status"] = status
    if q and q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"number": rx}, {"customer_name": rx}, {"items.name": rx}]
    return query


@router.post("", status_code=201)
def create_sale(body: SaleIn, user: str = Depends(require_admin)):
    done: list = []
    lines: list = []
    try:
        for it in body.items:
            p = products.find_one({"_id": oid(it.product_id)})
            if not p:
                raise HTTPException(status_code=404, detail="Téléphone introuvable")
            res = products.update_one(
                {
                    "_id": p["_id"],
                    "variants": {"$elemMatch": {"color": it.color, "storage": it.storage, "stock": {"$gte": it.quantity}}},
                },
                {"$inc": {"variants.$.stock": -it.quantity}},
            )
            if res.matched_count == 0:
                raise HTTPException(
                    status_code=400, detail=f"Stock insuffisant : {p['name']} ({it.color}, {it.storage})"
                )
            done.append((p["_id"], it.color, it.storage, it.quantity))
            lines.append(
                {
                    "product_id": str(p["_id"]),
                    "name": p["name"],
                    "brand": p["brand"],
                    "color": it.color,
                    "storage": it.storage,
                    "quantity": it.quantity,
                    "unit_price": it.unit_price or p["price"],
                    "unit_cost": p.get("cost", 0) or 0,
                }
            )
        total = round(sum(l["unit_price"] * l["quantity"] for l in lines), 2)
        profit = round(sum((l["unit_price"] - l["unit_cost"]) * l["quantity"] for l in lines), 2)
        doc = {
            "number": next_number(),
            "items": lines,
            "items_count": sum(l["quantity"] for l in lines),
            "total": total,
            "profit": profit,
            "customer_name": body.customer_name,
            "payment_method": body.payment_method,
            "note": body.note,
            "status": "completed",
            "seller": user,
            "created_at": datetime.now(timezone.utc),
        }
        doc["_id"] = sales.insert_one(doc).inserted_id
        record_sale_event("sale_created", doc)
        return ser(doc)
    except Exception:
        rollback(done)
        raise


@router.get("")
def list_sales(
    start: Optional[str] = None,
    end: Optional[str] = None,
    q: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(25, ge=1, le=200),
    skip: int = Query(0, ge=0),
    user: str = Depends(require_admin),
):
    query = build_query(start, end, q, status)
    total = sales.count_documents(query)
    rows = sales.find(query).sort("created_at", -1).skip(skip).limit(limit)
    return {"total": total, "items": [ser(r) for r in rows]}


@router.get("/export.csv")
def export_csv(
    start: Optional[str] = None,
    end: Optional[str] = None,
    q: Optional[str] = None,
    status: Optional[str] = None,
    user: str = Depends(require_admin),
):
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(["Numéro", "Date", "Client", "Paiement", "Articles", "Total", "Bénéfice", "Statut"])
    for s in sales.find(build_query(start, end, q, status)).sort("created_at", -1):
        articles = " | ".join(f"{i['quantity']}x {i['name']} {i['color']} {i['storage']}" for i in s["items"])
        w.writerow(
            [
                s["number"],
                s["created_at"].strftime("%Y-%m-%d %H:%M"),
                s.get("customer_name") or "Client comptoir",
                PAYMENT_LABELS.get(s["payment_method"], s["payment_method"]),
                articles,
                s["total"],
                s["profit"],
                "Annulée" if s["status"] == "cancelled" else "Validée",
            ]
        )
    return Response(
        content="\ufeff" + buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="ventes-mobyra.csv"'},
    )


@router.get("/{id}")
def get_sale(id: str, user: str = Depends(require_admin)):
    doc = sales.find_one({"_id": oid(id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Vente introuvable")
    return ser(doc)


@router.post("/{id}/cancel")
def cancel_sale(id: str, user: str = Depends(require_admin)):
    sale = sales.find_one_and_update(
        {"_id": oid(id), "status": "completed"},
        {"$set": {"status": "cancelled", "cancelled_at": datetime.now(timezone.utc)}},
        return_document=ReturnDocument.AFTER,
    )
    if not sale:
        raise HTTPException(status_code=400, detail="Vente introuvable ou déjà annulée")
    for line in sale["items"]:
        products.update_one(
            {
                "_id": ObjectId(line["product_id"]),
                "variants": {"$elemMatch": {"color": line["color"], "storage": line["storage"]}},
            },
            {"$inc": {"variants.$.stock": line["quantity"]}},
        )
    record_sale_event("sale_cancelled", sale)
    return ser(sale)
