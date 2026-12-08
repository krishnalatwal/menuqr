"""Smoke tests for the MenuQR backend.

Run from backend/ with the venv python:
    python test_smoke.py

Uses a throwaway SQLite file (no Supabase project needed) and overrides the
auth dependency with a fixed owner id, so no real JWTs or network are needed.
The two 401 checks run against the REAL auth dependency with a malformed
token, so they prove the guard actually rejects bad credentials.

Exits 0 only if every check passes.
"""
import os
import sys

# Test config must be set BEFORE importing the app (database.py reads the
# env at import time).
os.environ["DATABASE_URL"] = "sqlite:///./menuqr_test.db"
os.environ["SUPABASE_URL"] = "https://example.supabase.co"

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient  # noqa: E402

import models  # noqa: E402
from auth import get_current_user_id  # noqa: E402
from database import Base, SessionLocal, engine  # noqa: E402
from main import app  # noqa: E402

OWNER_ID = "11111111-1111-1111-1111-111111111111"
OTHER_ID = "22222222-2222-2222-2222-222222222222"

results = []


def check(name, fn):
    try:
        fn()
    except Exception as e:
        results.append((name, False, repr(e)))
        print(f"FAIL {name}: {e!r}")
    else:
        results.append((name, True, ""))
        print(f"PASS {name}")


def fresh_db():
    db_path = "./menuqr_test.db"
    if os.path.exists(db_path):
        os.remove(db_path)
    Base.metadata.create_all(bind=engine)


def main():
    fresh_db()

    # ---- checks against the REAL auth dependency (no override) ----
    with TestClient(app) as client:
        def t_health():
            assert client.get("/health").json() == {"status": "ok"}

        def t_public_404():
            r = client.get("/api/r/no-such-menu")
            assert r.status_code == 404, r.status_code

        def t_qr_404():
            r = client.get("/api/r/no-such-menu/qr")
            assert r.status_code == 404, r.status_code

        def t_owner_no_token():
            r = client.get("/api/restaurants/me")
            assert r.status_code == 401, r.status_code

        def t_owner_bad_token():
            r = client.get(
                "/api/restaurants/me",
                headers={"Authorization": "Bearer not-a-token"},
            )
            assert r.status_code == 401, r.status_code

        def t_view_unknown_slug():
            r = client.post("/api/r/no-such-menu/view", json={})
            assert r.status_code == 404, r.status_code

        for name, fn in [
            ("health", t_health),
            ("public menu 404", t_public_404),
            ("qr 404", t_qr_404),
            ("owner 401 without token", t_owner_no_token),
            ("owner 401 with malformed token", t_owner_bad_token),
            ("view 404 unknown slug", t_view_unknown_slug),
        ]:
            check(name, fn)

    # ---- owner + public flows with auth overridden ----
    app.dependency_overrides[get_current_user_id] = lambda: OWNER_ID
    try:
        with TestClient(app) as client:
            state = {}

            def t_create_restaurant():
                r = client.put(
                    "/api/restaurants/me",
                    json={
                        "name": "Masala House",
                        "address": "12 MG Road",
                        "hours": "11am – 11pm",
                        "phone": "9876543210",
                    },
                )
                assert r.status_code == 200, r.text
                body = r.json()
                assert body["slug"] == "masala-house", body
                assert body["name"] == "Masala House"
                state["slug"] = body["slug"]

            def t_get_restaurant():
                r = client.get("/api/restaurants/me")
                assert r.status_code == 200, r.text
                assert r.json()["slug"] == "masala-house"

            def t_create_categories():
                r = client.post(
                    "/api/restaurants/me/categories", json={"name": "Starters"}
                )
                assert r.status_code == 201, r.text
                state["cat1"] = r.json()["id"]
                r = client.post(
                    "/api/restaurants/me/categories", json={"name": "Mains"}
                )
                assert r.status_code == 201, r.text
                state["cat2"] = r.json()["id"]

            def t_create_item():
                r = client.post(
                    "/api/restaurants/me/items",
                    json={
                        "category_id": state["cat1"],
                        "name": "Paneer Tikka",
                        "description": "Char-grilled cottage cheese",
                        "price_paise": 24900,
                        "veg": "veg",
                        "spice": 2,
                        "bestseller": True,
                    },
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["price_paise"] == 24900
                assert body["bestseller"] is True
                state["item1"] = body["id"]

            def t_create_item_bad_category():
                r = client.post(
                    "/api/restaurants/me/items",
                    json={
                        "category_id": "33333333-3333-3333-3333-333333333333",
                        "name": "Ghost Dish",
                        "price_paise": 100,
                    },
                )
                assert r.status_code == 404, r.status_code

            def t_list_items():
                r = client.get(
                    "/api/restaurants/me/items",
                    params={"category_id": state["cat1"]},
                )
                assert r.status_code == 200, r.text
                assert len(r.json()) == 1

            def t_public_menu():
                r = client.get(f"/api/r/{state['slug']}")
                assert r.status_code == 200, r.text
                body = r.json()
                assert body["restaurant"]["name"] == "Masala House"
                assert len(body["categories"]) == 2
                starters = body["categories"][0]
                assert starters["name"] == "Starters"
                assert len(starters["items"]) == 1
                assert starters["items"][0]["name"] == "Paneer Tikka"

            def t_log_views():
                r = client.post(f"/api/r/{state['slug']}/view", json={})
                assert r.status_code == 200, r.text
                r = client.post(
                    f"/api/r/{state['slug']}/view",
                    json={"item_id": state["item1"]},
                )
                assert r.status_code == 200, r.text
                r = client.post(
                    f"/api/r/{state['slug']}/view",
                    json={"item_id": "33333333-3333-3333-3333-333333333333"},
                )
                assert r.status_code == 400, r.status_code

            def t_qr_png():
                r = client.get(f"/api/r/{state['slug']}/qr")
                assert r.status_code == 200, r.status_code
                assert r.headers["content-type"].startswith("image/png"), r.headers
                assert r.content[:8] == b"\x89PNG\r\n\x1a\n", r.content[:8]
                assert len(r.content) > 500

            def t_analytics():
                r = client.get("/api/restaurants/me/analytics")
                assert r.status_code == 200, r.text
                body = r.json()
                assert body["total_views"] >= 2, body
                assert len(body["views_per_day"]) == 14, body
                assert body["most_viewed"][0]["name"] == "Paneer Tikka"
                assert body["most_viewed"][0]["views"] == 1

            # ---- Phase 2: ordering + UPI + combos + specials ----
            def t_phase2_setup():
                # UPI ID on the restaurant + two more dishes for combos.
                r = client.put(
                    "/api/restaurants/me",
                    json={
                        "name": "Masala House",
                        "address": "12 MG Road",
                        "hours": "11am – 11pm",
                        "phone": "9876543210",
                        "upi_id": "masalahouse@okhdfcbank",
                    },
                )
                assert r.status_code == 200, r.text
                assert r.json()["upi_id"] == "masalahouse@okhdfcbank", r.json()
                assert r.json()["slug"] == "masala-house", r.json()
                for name, price in [("Masala Dosa", 12000), ("Filter Coffee", 4000)]:
                    r = client.post(
                        "/api/restaurants/me/items",
                        json={
                            "category_id": state["cat1"],
                            "name": name,
                            "price_paise": price,
                            "veg": "veg",
                        },
                    )
                    assert r.status_code == 201, r.text
                    state["item2" if name == "Masala Dosa" else "item3"] = r.json()["id"]

            def t_create_combo():
                r = client.post(
                    "/api/restaurants/me/combos",
                    json={
                        "name": "South Indian Combo",
                        "item_ids": [state["item1"], state["item2"]],
                        "price_paise": 29900,
                    },
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["name"] == "South Indian Combo"
                assert body["price_paise"] == 29900
                assert body["active"] is True
                state["combo1"] = body["id"]

            def t_create_combo_validation():
                r = client.post(
                    "/api/restaurants/me/combos",
                    json={
                        "name": "Too Small",
                        "item_ids": [state["item1"]],
                        "price_paise": 100,
                    },
                )
                assert r.status_code == 422, r.status_code
                r = client.post(
                    "/api/restaurants/me/combos",
                    json={
                        "name": "Ghost Combo",
                        "item_ids": [
                            state["item1"],
                            "33333333-3333-3333-3333-333333333333",
                        ],
                        "price_paise": 100,
                    },
                )
                assert r.status_code == 400, r.status_code

            def t_set_special():
                r = client.patch(
                    f"/api/restaurants/me/items/{state['item2']}/special",
                    json={"special_price_paise": 9900},
                )
                assert r.status_code == 200, r.text
                body = r.json()
                assert body["special_price_paise"] == 9900
                assert body["active"] is True
                state["special_item2"] = body

            def t_public_menu_phase2():
                r = client.get(f"/api/r/{state['slug']}")
                assert r.status_code == 200, r.text
                body = r.json()
                assert len(body["combos"]) == 1, body["combos"]
                assert body["combos"][0]["name"] == "South Indian Combo"
                assert len(body["specials"]) == 1, body["specials"]
                assert body["specials"][0]["item_id"] == state["item2"]
                assert body["specials"][0]["special_price_paise"] == 9900

            def t_create_order_server_pricing():
                # Paneer Tikka 24900 x2 + Masala Dosa at its SPECIAL price
                # 9900 x1 = 59700. The client sends no total — the server
                # prices it from the DB.
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 4,
                        "customer_name": "Test Customer",
                        "items": [
                            {"item_id": state["item1"], "quantity": 2},
                            {
                                "item_id": state["item2"],
                                "quantity": 1,
                                "note": "Less spicy",
                            },
                        ],
                    },
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["total_paise"] == 59700, body
                assert body["status"] == "placed"
                assert body["payment_status"] == "unpaid"
                assert body["number"] == 1, body
                assert body["table_no"] == 4
                assert len(body["items"]) == 2
                assert body["items"][1]["note"] == "Less spicy"
                assert body["items"][1]["price_paise"] == 9900, body
                assert body["upi_pay_link"] is not None, body
                assert body["upi_pay_link"].startswith(
                    "upi://pay?pa=masalahouse%40okhdfcbank"
                ), body["upi_pay_link"]
                assert "am=597" in body["upi_pay_link"], body["upi_pay_link"]
                state["order1"] = body["id"]

            def t_create_order_combo():
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 7,
                        "items": [{"combo_id": state["combo1"], "quantity": 1}],
                    },
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["total_paise"] == 29900, body
                assert body["number"] == 2, body
                assert body["items"][0]["name"] == "South Indian Combo"
                assert body["items"][0]["combo_id"] == state["combo1"]
                state["order2"] = body["id"]

            def t_create_order_errors():
                # Unknown dish.
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 1,
                        "items": [
                            {
                                "item_id": "33333333-3333-3333-3333-333333333333",
                                "quantity": 1,
                            }
                        ],
                    },
                )
                assert r.status_code == 400, r.status_code
                # Both item and combo on one line.
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 1,
                        "items": [
                            {
                                "item_id": state["item1"],
                                "combo_id": state["combo1"],
                                "quantity": 1,
                            }
                        ],
                    },
                )
                assert r.status_code == 400, r.status_code
                # Unknown restaurant slug.
                r = client.post(
                    "/api/r/no-such-menu/orders",
                    json={
                        "table_no": 1,
                        "items": [{"item_id": state["item1"], "quantity": 1}],
                    },
                )
                assert r.status_code == 404, r.status_code
                # Sold-out dish is rejected, then put back in stock.
                r = client.put(
                    f"/api/restaurants/me/items/{state['item3']}",
                    json={"in_stock": False},
                )
                assert r.status_code == 200, r.text
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 1,
                        "items": [{"item_id": state["item3"], "quantity": 1}],
                    },
                )
                assert r.status_code == 400, r.status_code
                r = client.put(
                    f"/api/restaurants/me/items/{state['item3']}",
                    json={"in_stock": True},
                )
                assert r.status_code == 200, r.text

            def t_get_order_public():
                r = client.get(f"/api/r/{state['slug']}/orders/{state['order1']}")
                assert r.status_code == 200, r.text
                assert r.json()["total_paise"] == 59700
                r = client.get(
                    f"/api/r/no-such-menu/orders/{state['order1']}"
                )
                assert r.status_code == 404, r.status_code
                r = client.get(
                    f"/api/r/{state['slug']}/orders/33333333-3333-3333-3333-333333333333"
                )
                assert r.status_code == 404, r.status_code

            def t_upi_ref_and_qr():
                r = client.post(
                    f"/api/r/{state['slug']}/orders/{state['order1']}/upi-ref",
                    json={"upi_ref": "UPI123456789"},
                )
                assert r.status_code == 200, r.text
                assert r.json()["payment_status"] == "pending_verification"
                assert r.json()["upi_ref"] == "UPI123456789"
                r = client.get(
                    f"/api/r/{state['slug']}/orders/{state['order1']}/upi-qr"
                )
                assert r.status_code == 200, r.status_code
                assert r.headers["content-type"].startswith("image/png")
                assert r.content[:8] == b"\x89PNG\r\n\x1a\n"
                assert len(r.content) > 500

            def t_owner_list_orders():
                r = client.get("/api/restaurants/me/orders")
                assert r.status_code == 200, r.text
                body = r.json()
                assert len(body) == 2, body
                assert body[0]["number"] == 2, body  # newest first
                r = client.get(
                    "/api/restaurants/me/orders", params={"status": "active"}
                )
                assert len(r.json()) == 2
                r = client.get(
                    "/api/restaurants/me/orders", params={"status": "served"}
                )
                assert len(r.json()) == 0
                r = client.get(
                    "/api/restaurants/me/orders", params={"today": "true"}
                )
                assert len(r.json()) == 2

            def t_owner_patch_order():
                r = client.patch(
                    f"/api/restaurants/me/orders/{state['order1']}",
                    json={"status": "preparing"},
                )
                assert r.status_code == 200, r.text
                assert r.json()["status"] == "preparing"
                r = client.patch(
                    f"/api/restaurants/me/orders/{state['order1']}",
                    json={"status": "ready", "payment_status": "verified"},
                )
                assert r.status_code == 200, r.text
                assert r.json()["status"] == "ready"
                assert r.json()["payment_status"] == "verified"
                r = client.patch(
                    f"/api/restaurants/me/orders/{state['order1']}",
                    json={"status": "flying"},
                )
                assert r.status_code == 422, r.status_code
                # A different owner cannot touch this order.
                app.dependency_overrides[get_current_user_id] = lambda: OTHER_ID
                try:
                    r = client.patch(
                        f"/api/restaurants/me/orders/{state['order1']}",
                        json={"status": "served"},
                    )
                    assert r.status_code == 404, r.status_code
                    r = client.get("/api/restaurants/me/orders")
                    assert r.status_code == 404, r.status_code
                finally:
                    app.dependency_overrides[get_current_user_id] = lambda: OWNER_ID

            def t_cancel_reopen_rejected():
                r = client.patch(
                    f"/api/restaurants/me/orders/{state['order2']}",
                    json={"status": "cancelled"},
                )
                assert r.status_code == 200, r.text
                assert r.json()["status"] == "cancelled"
                r = client.patch(
                    f"/api/restaurants/me/orders/{state['order2']}",
                    json={"status": "placed"},
                )
                assert r.status_code == 400, r.status_code

            def t_clear_special():
                r = client.patch(
                    f"/api/restaurants/me/items/{state['item2']}/special",
                    json={"special_price_paise": None},
                )
                assert r.status_code == 200, r.text
                assert r.json()["active"] is False
                r = client.get(f"/api/r/{state['slug']}")
                assert r.json()["specials"] == [], r.json()["specials"]

            def t_deactivate_combo():
                r = client.patch(
                    f"/api/restaurants/me/combos/{state['combo1']}",
                    json={"active": False},
                )
                assert r.status_code == 200, r.text
                assert r.json()["active"] is False
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 2,
                        "items": [{"combo_id": state["combo1"], "quantity": 1}],
                    },
                )
                assert r.status_code == 400, r.status_code
                r = client.get(f"/api/r/{state['slug']}")
                assert r.json()["combos"] == [], r.json()["combos"]

            def t_upi_qr_without_upi_id():
                # Clear the UPI ID, place an order, UPI QR must 404; then
                # restore the UPI ID.
                r = client.put(
                    "/api/restaurants/me",
                    json={
                        "name": "Masala House",
                        "address": "12 MG Road",
                        "hours": "11am – 11pm",
                        "phone": "9876543210",
                        "upi_id": "",
                    },
                )
                assert r.status_code == 200, r.text
                r = client.post(
                    f"/api/r/{state['slug']}/orders",
                    json={
                        "table_no": 9,
                        "items": [{"item_id": state["item3"], "quantity": 1}],
                    },
                )
                assert r.status_code == 201, r.text
                state["order3"] = r.json()["id"]
                assert r.json()["upi_pay_link"] is None
                r = client.get(
                    f"/api/r/{state['slug']}/orders/{state['order3']}/upi-qr"
                )
                assert r.status_code == 404, r.status_code
                r = client.put(
                    "/api/restaurants/me",
                    json={
                        "name": "Masala House",
                        "address": "12 MG Road",
                        "hours": "11am – 11pm",
                        "phone": "9876543210",
                        "upi_id": "masalahouse@okhdfcbank",
                    },
                )
                assert r.status_code == 200, r.text
                assert r.json()["upi_id"] == "masalahouse@okhdfcbank"

            def t_phase3_outlets():
                # Second outlet under the same owner.
                r = client.post(
                    "/api/restaurants/me/outlets",
                    json={
                        "name": "Masala House — Andheri",
                        "slug": "masala-house-andheri",
                        "address": "Andheri West",
                        "phone": "9876500000",
                    },
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["slug"] == "masala-house-andheri", body
                state["outlet2"] = body["id"]
                state["slug2"] = body["slug"]
                # The outlet list now has both.
                r = client.get("/api/restaurants/me/all")
                assert r.status_code == 200, r.text
                assert len(r.json()) == 2, r.json()
                assert [o["slug"] for o in r.json()] == [
                    "masala-house",
                    "masala-house-andheri",
                ]
                # Default behaviour is unchanged: /me is the first outlet.
                r = client.get("/api/restaurants/me")
                assert r.json()["slug"] == "masala-house"
                # ... and ?restaurant_id= picks the second outlet.
                r = client.get(
                    "/api/restaurants/me",
                    params={"restaurant_id": state["outlet2"]},
                )
                assert r.status_code == 200, r.text
                assert r.json()["slug"] == "masala-house-andheri"
                # A foreign outlet id is a 404.
                r = client.get(
                    "/api/restaurants/me",
                    params={
                        "restaurant_id": "33333333-3333-3333-3333-333333333333"
                    },
                )
                assert r.status_code == 404, r.status_code

            def t_phase3_outlet_isolation():
                # Menu built on outlet 2 only.
                r = client.post(
                    "/api/restaurants/me/categories",
                    params={"restaurant_id": state["outlet2"]},
                    json={"name": "Andheri Specials"},
                )
                assert r.status_code == 201, r.text
                state["cat_o2"] = r.json()["id"]
                r = client.post(
                    "/api/restaurants/me/items",
                    params={"restaurant_id": state["outlet2"]},
                    json={
                        "category_id": state["cat_o2"],
                        "name": "Vada Pav",
                        "price_paise": 5000,
                        "veg": "veg",
                    },
                )
                assert r.status_code == 201, r.text
                state["item_o2"] = r.json()["id"]
                # A category pins its outlet: an item in cat_o2 with the
                # FIRST outlet's id must be refused.
                r = client.get("/api/restaurants/me")
                outlet1_id = r.json()["id"]
                r = client.post(
                    "/api/restaurants/me/items",
                    params={"restaurant_id": outlet1_id},
                    json={
                        "category_id": state["cat_o2"],
                        "name": "Wrong Outlet Dish",
                        "price_paise": 100,
                    },
                )
                assert r.status_code == 404, r.status_code
                # ... while without a restaurant_id the category alone
                # decides the outlet, so this lands on outlet 2.
                r = client.post(
                    "/api/restaurants/me/items",
                    json={
                        "category_id": state["cat_o2"],
                        "name": "Bhel Puri",
                        "price_paise": 6000,
                        "veg": "veg",
                    },
                )
                assert r.status_code == 201, r.text
                state["item_o2b"] = r.json()["id"]
                # Lists are scoped per outlet.
                r = client.get("/api/restaurants/me/categories")
                assert [c["name"] for c in r.json()] == ["Starters", "Mains"], r.json()
                r = client.get(
                    "/api/restaurants/me/categories",
                    params={"restaurant_id": state["outlet2"]},
                )
                assert [c["name"] for c in r.json()] == ["Andheri Specials"]
                r = client.get(
                    "/api/restaurants/me/items",
                    params={"restaurant_id": state["outlet2"]},
                )
                assert len(r.json()) == 2, r.json()
                # A combo may not mix dishes from two outlets.
                r = client.post(
                    "/api/restaurants/me/combos",
                    params={"restaurant_id": state["outlet2"]},
                    json={
                        "name": "Cross Outlet Combo",
                        "item_ids": [state["item1"], state["item_o2"]],
                        "price_paise": 100,
                    },
                )
                assert r.status_code == 400, r.status_code
                # Orders on outlet 2: per-restaurant numbering restarts.
                r = client.post(
                    f"/api/r/{state['slug2']}/orders",
                    json={
                        "table_no": 3,
                        "items": [{"item_id": state["item_o2"], "quantity": 2}],
                    },
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["total_paise"] == 10000, body
                assert body["number"] == 1, body
                state["order_o2"] = body["id"]
                # Owner order lists are scoped too.
                r = client.get("/api/restaurants/me/orders")
                assert len(r.json()) == 3, r.json()
                r = client.get(
                    "/api/restaurants/me/orders",
                    params={"restaurant_id": state["outlet2"]},
                )
                assert len(r.json()) == 1, r.json()
                # An outlet-2 order is not visible under outlet 1's slug.
                r = client.get(
                    f"/api/r/{state['slug']}/orders/{state['order_o2']}"
                )
                assert r.status_code == 404, r.status_code

            def t_phase3_staff():
                # Create a kitchen staff member with a PIN.
                r = client.post(
                    "/api/restaurants/me/staff",
                    json={"name": "Ravi", "pin": "1234"},
                )
                assert r.status_code == 201, r.text
                body = r.json()
                assert body["name"] == "Ravi"
                assert body["role"] == "kitchen"
                assert "pin" not in body and "pin_hash" not in body, body
                state["staff_ravi"] = body["id"]
                # Duplicate name and a too-short PIN are refused.
                r = client.post(
                    "/api/restaurants/me/staff",
                    json={"name": "Ravi", "pin": "9999"},
                )
                assert r.status_code == 400, r.status_code
                r = client.post(
                    "/api/restaurants/me/staff",
                    json={"name": "Short", "pin": "12"},
                )
                assert r.status_code == 422, r.status_code
                r = client.get("/api/restaurants/me/staff")
                assert [s["name"] for s in r.json()] == ["Ravi"], r.json()
                # Staff login: wrong PIN / name / slug all 401.
                for payload in [
                    {"slug": "masala-house", "name": "Ravi", "pin": "0000"},
                    {"slug": "masala-house", "name": "Nobody", "pin": "1234"},
                    {"slug": "no-such-menu", "name": "Ravi", "pin": "1234"},
                ]:
                    r = client.post("/api/staff/login", json=payload)
                    assert r.status_code == 401, (payload, r.status_code)
                r = client.post(
                    "/api/staff/login",
                    json={"slug": "masala-house", "name": "Ravi", "pin": "1234"},
                )
                assert r.status_code == 200, r.text
                body = r.json()
                assert body["token"], body
                assert body["restaurant_name"] == "Masala House"
                staff_headers = {"Authorization": f"Bearer {body['token']}"}
                # The board shows only this outlet's active orders.
                r = client.get("/api/staff/orders", headers=staff_headers)
                assert r.status_code == 200, r.text
                board = r.json()
                assert len(board) == 2, board  # order3 placed + order1 ready
                assert board[0]["number"] == 3, board  # newest first
                assert board[0]["status"] == "placed"
                # Staff advance placed -> preparing -> ready, one step each.
                r = client.patch(
                    f"/api/staff/orders/{state['order3']}",
                    json={"status": "preparing"},
                    headers=staff_headers,
                )
                assert r.status_code == 200, r.text
                assert r.json()["status"] == "preparing"
                r = client.patch(
                    f"/api/staff/orders/{state['order3']}",
                    json={"status": "ready"},
                    headers=staff_headers,
                )
                assert r.status_code == 200, r.text
                # Serving and going backwards are NOT staff actions.
                for bad in ["served", "placed", "cancelled"]:
                    r = client.patch(
                        f"/api/staff/orders/{state['order3']}",
                        json={"status": bad},
                        headers=staff_headers,
                    )
                    assert r.status_code in (400, 422), (bad, r.status_code)
                # Staff tokens open nothing else. (The owner routes run
                # under an auth override in this suite, so clear it here
                # to test the real guard — same pattern as the owner
                # patch test above.)
                app.dependency_overrides.clear()
                try:
                    r = client.get("/api/restaurants/me", headers=staff_headers)
                    assert r.status_code == 401, r.status_code
                    r = client.patch(
                        f"/api/restaurants/me/orders/{state['order3']}",
                        json={"status": "served"},
                        headers=staff_headers,
                    )
                    assert r.status_code == 401, r.status_code
                finally:
                    app.dependency_overrides[get_current_user_id] = (
                        lambda: OWNER_ID
                    )
                r = client.get("/api/staff/orders")
                assert r.status_code == 401, r.status_code
                r = client.get(
                    "/api/staff/orders",
                    headers={"Authorization": "Bearer garbage"},
                )
                assert r.status_code == 401, r.status_code
                # A staff member of outlet 1 cannot log in to outlet 2.
                r = client.post(
                    "/api/staff/login",
                    json={
                        "slug": "masala-house-andheri",
                        "name": "Ravi",
                        "pin": "1234",
                    },
                )
                assert r.status_code == 401, r.status_code
                # Outlet 2 gets its own staff member and its own board.
                r = client.post(
                    "/api/restaurants/me/staff",
                    params={"restaurant_id": state["outlet2"]},
                    json={"name": "Meena", "pin": "5678"},
                )
                assert r.status_code == 201, r.text
                r = client.post(
                    "/api/staff/login",
                    json={
                        "slug": "masala-house-andheri",
                        "name": "Meena",
                        "pin": "5678",
                    },
                )
                assert r.status_code == 200, r.text
                meena_headers = {"Authorization": f"Bearer {r.json()['token']}"}
                r = client.get("/api/staff/orders", headers=meena_headers)
                assert len(r.json()) == 1, r.json()
                assert r.json()[0]["id"] == state["order_o2"]
                # Removing staff kills their session at once.
                r = client.delete(
                    f"/api/restaurants/me/staff/{state['staff_ravi']}"
                )
                assert r.status_code == 204, r.status_code
                r = client.get("/api/staff/orders", headers=staff_headers)
                assert r.status_code == 401, r.status_code
                r = client.post(
                    "/api/staff/login",
                    json={"slug": "masala-house", "name": "Ravi", "pin": "1234"},
                )
                assert r.status_code == 401, r.status_code

            def t_phase3_translations():
                # Hindi name/description for a dish and a category.
                r = client.put(
                    f"/api/restaurants/me/items/{state['item1']}/translation",
                    json={
                        "lang": "hi",
                        "name": "पनीर टिक्का",
                        "description": "चारकोल पर सेंका पनीर",
                    },
                )
                assert r.status_code == 200, r.text
                assert r.json()["name"] == "पनीर टिक्का"
                r = client.put(
                    f"/api/restaurants/me/categories/{state['cat1']}/translation",
                    json={"lang": "hi", "name": "स्टार्टर्स"},
                )
                assert r.status_code == 200, r.text
                r = client.get("/api/restaurants/me/translations")
                assert r.status_code == 200, r.text
                assert len(r.json()) == 2, r.json()
                # The public menu serves them (and no owner-only fields).
                r = client.get(f"/api/r/{state['slug']}")
                body = r.json()
                assert "whatsapp_number" not in body["restaurant"], body["restaurant"]
                assert "owner_id" not in body["restaurant"], body["restaurant"]
                by_item = {
                    t["item_id"]: t for t in body["translations"] if t["item_id"]
                }
                assert by_item[state["item1"]]["name"] == "पनीर टिक्का"
                assert by_item[state["item1"]]["lang"] == "hi"
                by_cat = {
                    t["category_id"]: t
                    for t in body["translations"]
                    if t["category_id"]
                }
                assert by_cat[state["cat1"]]["name"] == "स्टार्टर्स"
                # Re-saving the same translation updates it, no duplicate.
                r = client.put(
                    f"/api/restaurants/me/items/{state['item1']}/translation",
                    json={"lang": "hi", "name": "पनीर टिक्का स्पेशल"},
                )
                assert r.status_code == 200, r.text
                r = client.get("/api/restaurants/me/translations")
                assert len(r.json()) == 2, r.json()
                # Deleting clears them again.
                r = client.delete(
                    f"/api/restaurants/me/items/{state['item1']}/translation"
                )
                assert r.status_code == 204, r.status_code
                r = client.delete(
                    f"/api/restaurants/me/categories/{state['cat1']}/translation"
                )
                assert r.status_code == 204, r.status_code
                r = client.get("/api/restaurants/me/translations")
                assert r.json() == [], r.json()

            def t_phase3_whatsapp_number_private():
                # The owner can set a WhatsApp number; the public menu
                # must never show it.
                r = client.put(
                    "/api/restaurants/me",
                    json={
                        "name": "Masala House",
                        "address": "12 MG Road",
                        "hours": "11am – 11pm",
                        "phone": "9876543210",
                        "upi_id": "masalahouse@okhdfcbank",
                        "whatsapp_number": "919876543210",
                    },
                )
                assert r.status_code == 200, r.text
                assert r.json()["whatsapp_number"] == "919876543210"
                r = client.get(f"/api/r/{state['slug']}")
                assert "whatsapp_number" not in r.json()["restaurant"]

            def t_phase3_analytics_v2():
                from datetime import datetime, timezone

                r = client.get("/api/restaurants/me/analytics")
                assert r.status_code == 200, r.text
                body = r.json()
                # Best sellers: cancelled orders never count, so the
                # cancelled South Indian Combo is absent.
                assert body["best_sellers"][0]["name"] == "Paneer Tikka", body[
                    "best_sellers"
                ]
                assert body["best_sellers"][0]["qty"] == 2
                assert body["best_sellers"][0]["revenue_paise"] == 49800
                assert {
                    b["name"] for b in body["best_sellers"]
                } == {"Paneer Tikka", "Masala Dosa", "Filter Coffee"}
                # Revenue per day: today is order1 (59700) + order3 (4000).
                today = datetime.now(timezone.utc).date().isoformat()
                today_rev = next(
                    d for d in body["revenue_per_day"] if d["date"] == today
                )
                assert today_rev["revenue_paise"] == 63700, today_rev
                assert today_rev["orders"] == 2
                assert sum(d["orders"] for d in body["revenue_per_day"]) == 2
                # Peak hours: 24 buckets, all of today's orders in one.
                assert len(body["peak_hours"]) == 24
                assert sum(h["orders"] for h in body["peak_hours"]) == 2
                assert max(h["orders"] for h in body["peak_hours"]) == 2
                # Phase 1 analytics still there.
                assert body["total_views"] >= 2
                assert len(body["views_per_day"]) == 14
                # Outlet 2 has only its own numbers.
                r = client.get(
                    "/api/restaurants/me/analytics",
                    params={"restaurant_id": state["outlet2"]},
                )
                body2 = r.json()
                assert len(body2["best_sellers"]) == 1, body2["best_sellers"]
                assert body2["best_sellers"][0]["name"] == "Vada Pav"
                assert body2["best_sellers"][0]["qty"] == 2
                assert body2["best_sellers"][0]["revenue_paise"] == 10000
                today_rev2 = next(
                    d for d in body2["revenue_per_day"] if d["date"] == today
                )
                assert today_rev2["revenue_paise"] == 10000
                assert today_rev2["orders"] == 1

            def t_update_item():
                r = client.put(
                    f"/api/restaurants/me/items/{state['item1']}",
                    json={"in_stock": False, "price_paise": 25900},
                )
                assert r.status_code == 200, r.text
                assert r.json()["in_stock"] is False
                assert r.json()["price_paise"] == 25900

            def t_move_category():
                r = client.post(
                    f"/api/restaurants/me/categories/{state['cat2']}/move",
                    json={"direction": "up"},
                )
                assert r.status_code == 200, r.text
                r = client.get("/api/restaurants/me/categories")
                assert r.json()[0]["name"] == "Mains", r.json()

            def t_delete_item_and_category():
                r = client.delete(f"/api/restaurants/me/items/{state['item1']}")
                assert r.status_code == 204, r.status_code
                r = client.delete(f"/api/restaurants/me/categories/{state['cat1']}")
                assert r.status_code == 204, r.status_code

            for name, fn in [
                ("create restaurant (slug auto)", t_create_restaurant),
                ("get restaurant", t_get_restaurant),
                ("create categories", t_create_categories),
                ("create item", t_create_item),
                ("create item bad category 404", t_create_item_bad_category),
                ("list items by category", t_list_items),
                ("public menu", t_public_menu),
                ("log views (+400 bad item)", t_log_views),
                ("qr returns PNG", t_qr_png),
                ("analytics", t_analytics),
                ("phase2 setup (upi id + dishes)", t_phase2_setup),
                ("phase2 create combo", t_create_combo),
                ("phase2 combo validation", t_create_combo_validation),
                ("phase2 set special", t_set_special),
                ("phase2 public menu combos+specials", t_public_menu_phase2),
                ("phase2 create order server pricing", t_create_order_server_pricing),
                ("phase2 create order with combo", t_create_order_combo),
                ("phase2 create order errors", t_create_order_errors),
                ("phase2 get order public", t_get_order_public),
                ("phase2 upi ref + upi qr", t_upi_ref_and_qr),
                ("phase2 owner list orders", t_owner_list_orders),
                ("phase2 owner patch order", t_owner_patch_order),
                ("phase2 cancel cannot reopen", t_cancel_reopen_rejected),
                ("phase2 clear special", t_clear_special),
                ("phase2 deactivate combo", t_deactivate_combo),
                ("phase2 upi qr without upi id", t_upi_qr_without_upi_id),
                ("phase3 outlets", t_phase3_outlets),
                ("phase3 outlet isolation", t_phase3_outlet_isolation),
                ("phase3 staff pin + board", t_phase3_staff),
                ("phase3 translations", t_phase3_translations),
                ("phase3 whatsapp number private", t_phase3_whatsapp_number_private),
                ("phase3 analytics v2", t_phase3_analytics_v2),
                ("update item", t_update_item),
                ("move category up", t_move_category),
                ("delete item + category", t_delete_item_and_category),
            ]:
                check(name, fn)
    finally:
        app.dependency_overrides.clear()

    # ---- owner isolation: a different owner sees nothing of the first ----
    app.dependency_overrides[get_current_user_id] = lambda: OTHER_ID
    try:
        with TestClient(app) as client:
            def t_other_owner_no_restaurant():
                r = client.get("/api/restaurants/me")
                assert r.status_code == 404, r.status_code

            check("other owner gets 404 for restaurant", t_other_owner_no_restaurant)
    finally:
        app.dependency_overrides.clear()

    # Direct DB sanity: the view rows really landed.
    db = SessionLocal()
    try:
        assert db.query(models.MenuView).count() >= 2
        print("PASS view rows persisted in DB")
        results.append(("view rows persisted in DB", True, ""))
    except Exception as e:
        print(f"FAIL view rows persisted in DB: {e!r}")
        results.append(("view rows persisted in DB", False, repr(e)))
    finally:
        db.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("FAILED:", [name for name, _, _ in failed])
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
