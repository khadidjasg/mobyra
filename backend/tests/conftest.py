import os
import sys

import mongomock
import pymongo
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
os.environ.update(JWT_SECRET="test-secret-0123456789-0123456789", ADMIN_USERNAME="admin", ADMIN_PASSWORD="test-password")
os.environ["SALES_TABLE"] = ""
pymongo.MongoClient = lambda *a, **k: mongomock.MongoClient()


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from app.db import counters, products, sales
    from app.main import app

    for collection in (products, sales, counters):
        collection.delete_many({})
    return TestClient(app)


@pytest.fixture
def auth(client):
    res = client.post("/api/auth/login", json={"username": "admin", "password": "test-password"})
    return {"Authorization": f"Bearer {res.json()['token']}"}
