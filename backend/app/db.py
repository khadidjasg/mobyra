"""Connexion MongoDB, collections et utilitaires de sérialisation."""
from datetime import datetime

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException
from pymongo import ASCENDING, DESCENDING, MongoClient

from .config import DB_NAME, MONGO_URI

client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
db = client[DB_NAME]
products = db["products"]
sales = db["sales"]
counters = db["counters"]


def ensure_indexes() -> None:
    products.create_index([("brand", ASCENDING)])
    products.create_index([("price", ASCENDING)])
    sales.create_index([("created_at", DESCENDING)])
    sales.create_index([("number", ASCENDING)], unique=True)


def oid(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=400, detail="Identifiant invalide")


def ser(obj):
    """Convertit un document Mongo en JSON : _id -> id, ObjectId -> str, datetime -> ISO UTC."""
    if isinstance(obj, dict):
        return {("id" if k == "_id" else k): ser(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [ser(v) for v in obj]
    if isinstance(obj, ObjectId):
        return str(obj)
    if isinstance(obj, datetime):
        return obj.replace(tzinfo=None).isoformat() + "Z"
    return obj
