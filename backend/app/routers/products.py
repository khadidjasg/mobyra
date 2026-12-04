import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from ..db import oid, products, ser
from ..schemas import ProductIn, StockAdjust
from ..security import optional_admin, require_admin

router = APIRouter(prefix="/api/products", tags=["products"])

SORTS = {
    "newest": [("_id", -1)],
    "price_asc": [("price", 1)],
    "price_desc": [("price", -1)],
    "name": [("name", 1)],
    "rating": [("rating", -1)],
}


def view(doc: dict, admin: Optional[str]) -> dict:
    out = ser(doc)
    if not admin:
        out.pop("cost", None)  # le prix d'achat reste privé
    return out


@router.get("")
def list_products(
    q: Optional[str] = None,
    brand: Optional[str] = None,
    minPrice: Optional[float] = None,
    maxPrice: Optional[float] = None,
    inStock: bool = False,
    sort: str = "newest",
    admin: Optional[str] = Depends(optional_admin),
):
    query: dict = {}
    if q and q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": rx}, {"brand": rx}, {"description": rx}]
    if brand:
        query["brand"] = {"$in": [b for b in brand.split(",") if b]}
    price: dict = {}
    if minPrice is not None:
        price["$gte"] = minPrice
    if maxPrice is not None:
        price["$lte"] = maxPrice
    if price:
        query["price"] = price
    if inStock:
        query["variants"] = {"$elemMatch": {"stock": {"$gt": 0}}}
    cursor = products.find(query).sort(SORTS.get(sort, SORTS["newest"]))
    return [view(d, admin) for d in cursor]


@router.get("/brands")
def list_brands():
    rows = products.aggregate([{"$group": {"_id": "$brand", "count": {"$sum": 1}}}, {"$sort": {"_id": 1}}])
    return [{"brand": r["_id"], "count": r["count"]} for r in rows]


@router.get("/{id}")
def get_product(id: str, admin: Optional[str] = Depends(optional_admin)):
    doc = products.find_one({"_id": oid(id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Téléphone introuvable")
    return view(doc, admin)


@router.post("", status_code=201)
def create_product(data: ProductIn, user: str = Depends(require_admin)):
    doc = data.model_dump()
    now = datetime.now(timezone.utc)
    doc["created_at"] = doc["updated_at"] = now
    doc["_id"] = products.insert_one(doc).inserted_id
    return ser(doc)


@router.put("/{id}")
def update_product(id: str, data: ProductIn, user: str = Depends(require_admin)):
    doc = data.model_dump()
    doc["updated_at"] = datetime.now(timezone.utc)
    res = products.update_one({"_id": oid(id)}, {"$set": doc})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Téléphone introuvable")
    return ser(products.find_one({"_id": oid(id)}))


@router.delete("/{id}")
def delete_product(id: str, user: str = Depends(require_admin)):
    res = products.delete_one({"_id": oid(id)})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Téléphone introuvable")
    return {"message": "Téléphone supprimé"}


@router.patch("/{id}/stock")
def adjust_stock(id: str, body: StockAdjust, user: str = Depends(require_admin)):
    delta = body.quantity if body.operation == "restock" else -body.quantity
    match = {"color": body.color, "storage": body.storage}
    if body.operation == "remove":
        match["stock"] = {"$gte": body.quantity}
    res = products.update_one(
        {"_id": oid(id), "variants": {"$elemMatch": match}},
        {"$inc": {"variants.$.stock": delta}, "$set": {"updated_at": datetime.now(timezone.utc)}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=400, detail="Stock insuffisant ou variante introuvable")
    return ser(products.find_one({"_id": oid(id)}))
