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
                order3 = r.json()["id"]
                assert r.json()["upi_pay_link"] is None
                r = client.get(
                    f"/api/r/{state['slug']}/orders/{order3}/upi-qr"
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
