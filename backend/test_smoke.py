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
