from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query

from ..config import LOW_STOCK_THRESHOLD
from ..db import products, sales
from ..security import require_admin

router = APIRouter(prefix="/api/analytics", tags=["analytics"], dependencies=[Depends(require_admin)])

DONE = {"status": "completed"}


def day_start(d: datetime = None) -> datetime:
    d = d or datetime.now(timezone.utc)
    return d.replace(hour=0, minute=0, second=0, microsecond=0)


def totals(start: datetime, end: datetime = None) -> dict:
    cond = {"$gte": start}
    if end:
        cond["$lt"] = end
    rows = list(
        sales.aggregate(
            [
                {"$match": {**DONE, "created_at": cond}},
                {
                    "$group": {
                        "_id": None,
                        "revenue": {"$sum": "$total"},
                        "profit": {"$sum": "$profit"},
                        "count": {"$sum": 1},
                        "items": {"$sum": "$items_count"},
                    }
                },
            ]
        )
    )
    r = rows[0] if rows else {}
    return {
        "revenue": round(r.get("revenue", 0), 2),
        "profit": round(r.get("profit", 0), 2),
        "count": r.get("count", 0),
        "items": r.get("items", 0),
    }


@router.get("/overview")
def overview(threshold: int = Query(LOW_STOCK_THRESHOLD, ge=1, le=100)):
    today = day_start()
    stock_rows = list(
        products.aggregate(
            [
                {"$unwind": "$variants"},
                {
                    "$group": {
                        "_id": None,
                        "units": {"$sum": "$variants.stock"},
                        "retail": {"$sum": {"$multiply": ["$price", "$variants.stock"]}},
                        "cost": {"$sum": {"$multiply": [{"$ifNull": ["$cost", 0]}, "$variants.stock"]}},
                        "low": {
                            "$sum": {
                                "$cond": [
                                    {"$and": [{"$gt": ["$variants.stock", 0]}, {"$lte": ["$variants.stock", threshold]}]},
                                    1,
                                    0,
                                ]
                            }
                        },
                        "out": {"$sum": {"$cond": [{"$eq": ["$variants.stock", 0]}, 1, 0]}},
                    }
                },
            ]
        )
    )
    s = stock_rows[0] if stock_rows else {}
    return {
        "products": products.count_documents({}),
        "brands": len(products.distinct("brand")),
        "units": s.get("units", 0),
        "stockValue": round(s.get("retail", 0), 2),
        "stockCost": round(s.get("cost", 0), 2),
        "lowStock": s.get("low", 0),
        "outOfStock": s.get("out", 0),
        "today": totals(today),
        "last30": totals(today - timedelta(days=29)),
        "previous30": totals(today - timedelta(days=59), today - timedelta(days=29)),
    }


@router.get("/revenue")
def revenue(days: int = Query(30, ge=7, le=365)):
    start = day_start() - timedelta(days=days - 1)
    rows = sales.aggregate(
        [
            {"$match": {**DONE, "created_at": {"$gte": start}}},
            {
                "$group": {
                    "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}},
                    "revenue": {"$sum": "$total"},
                    "profit": {"$sum": "$profit"},
                    "count": {"$sum": 1},
                }
            },
        ]
    )
    by_day = {r["_id"]: r for r in rows}
    out = []
    for i in range(days):
        key = (start + timedelta(days=i)).strftime("%Y-%m-%d")
        r = by_day.get(key)
        out.append(
            {
                "date": key,
                "revenue": round(r["revenue"], 2) if r else 0,
                "profit": round(r["profit"], 2) if r else 0,
                "count": r["count"] if r else 0,
            }
        )
    return out


@router.get("/top-products")
def top_products(days: int = Query(30, ge=1, le=365), limit: int = Query(8, ge=1, le=20)):
    start = day_start() - timedelta(days=days - 1)
    rows = sales.aggregate(
        [
            {"$match": {**DONE, "created_at": {"$gte": start}}},
            {"$unwind": "$items"},
            {
                "$group": {
                    "_id": "$items.name",
                    "brand": {"$first": "$items.brand"},
                    "units": {"$sum": "$items.quantity"},
                    "revenue": {"$sum": {"$multiply": ["$items.unit_price", "$items.quantity"]}},
                }
            },
            {"$sort": {"units": -1, "revenue": -1}},
            {"$limit": limit},
        ]
    )
    return [
        {"name": r["_id"], "brand": r["brand"], "units": r["units"], "revenue": round(r["revenue"], 2)} for r in rows
    ]


@router.get("/brands")
def brands(days: int = Query(30, ge=1, le=365)):
    start = day_start() - timedelta(days=days - 1)
    stock = products.aggregate(
        [
            {"$unwind": "$variants"},
            {
                "$group": {
                    "_id": "$brand",
                    "units": {"$sum": "$variants.stock"},
                    "value": {"$sum": {"$multiply": ["$price", "$variants.stock"]}},
                }
            },
            {"$sort": {"value": -1}},
        ]
    )
    sold = sales.aggregate(
        [
            {"$match": {**DONE, "created_at": {"$gte": start}}},
            {"$unwind": "$items"},
            {
                "$group": {
                    "_id": "$items.brand",
                    "units": {"$sum": "$items.quantity"},
                    "revenue": {"$sum": {"$multiply": ["$items.unit_price", "$items.quantity"]}},
                }
            },
            {"$sort": {"revenue": -1}},
        ]
    )
    return {
        "stock": [{"brand": r["_id"], "units": r["units"], "value": round(r["value"], 2)} for r in stock],
        "sales": [{"brand": r["_id"], "units": r["units"], "revenue": round(r["revenue"], 2)} for r in sold],
    }


@router.get("/payments")
def payments(days: int = Query(30, ge=1, le=365)):
    start = day_start() - timedelta(days=days - 1)
    rows = sales.aggregate(
        [
            {"$match": {**DONE, "created_at": {"$gte": start}}},
            {"$group": {"_id": "$payment_method", "count": {"$sum": 1}, "total": {"$sum": "$total"}}},
            {"$sort": {"total": -1}},
        ]
    )
    return [{"method": r["_id"], "count": r["count"], "total": round(r["total"], 2)} for r in rows]


@router.get("/low-stock")
def low_stock(threshold: int = Query(LOW_STOCK_THRESHOLD, ge=1, le=100)):
    rows = products.aggregate(
        [
            {"$unwind": "$variants"},
            {"$match": {"variants.stock": {"$lte": threshold}}},
            {"$sort": {"variants.stock": 1, "name": 1}},
            {"$limit": 50},
        ]
    )
    return [
        {
            "id": str(r["_id"]),
            "name": r["name"],
            "brand": r["brand"],
            "image_url": r.get("image_url", ""),
            "color": r["variants"]["color"],
            "storage": r["variants"]["storage"],
            "stock": r["variants"]["stock"],
        }
        for r in rows
    ]
