PHONE = {
    "name": "Téléphone test",
    "brand": "Marque",
    "description": "Description du téléphone de test",
    "price": 500,
    "cost": 300,
    "variants": [{"color": "Noir", "storage": "128GB", "stock": 3}],
}


def create_phone(client, auth):
    return client.post("/api/products", json=PHONE, headers=auth).json()


def sale_of(phone, quantity):
    return {"items": [{"product_id": phone["id"], "color": "Noir", "storage": "128GB", "quantity": quantity}]}


def stock(client, phone):
    return client.get(f"/api/products/{phone['id']}").json()["variants"][0]["stock"]


def test_writes_require_authentication(client):
    assert client.post("/api/products", json=PHONE).status_code == 401


def test_cost_is_hidden_from_visitors(client, auth):
    create_phone(client, auth)
    assert "cost" not in client.get("/api/products").json()[0]


def test_sale_then_cancellation_restores_stock(client, auth):
    phone = create_phone(client, auth)
    sale = client.post("/api/sales", json=sale_of(phone, 2), headers=auth)
    assert sale.status_code == 201
    assert stock(client, phone) == 1
    assert client.post(f"/api/sales/{sale.json()['id']}/cancel", headers=auth).status_code == 200
    assert stock(client, phone) == 3


def test_sale_above_stock_is_rejected(client, auth):
    phone = create_phone(client, auth)
    assert client.post("/api/sales", json=sale_of(phone, 4), headers=auth).status_code == 400
    assert stock(client, phone) == 3
