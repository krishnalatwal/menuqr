"""Owner routes for MenuQR — everything behind a verified Supabase JWT.

Every route trusts only the JWT ``sub`` (the Supabase user id). A restaurant
belongs to exactly one owner; categories and items are reachable only through
a restaurant the caller owns. Unknown or foreign ids answer 404 so nothing
about other owners' data leaks.
"""
import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

import models
import schemas
from auth import get_current_user_id, parse_owner_id
from database import get_db
from models import slugify
from routes_public import _order_out
from staff_auth import hash_pin

router = APIRouter()


def _parse_restaurant_id(value: str | None) -> uuid.UUID | None:
    """Parse an optional ``?restaurant_id=`` query value, or 404."""
    if value is None:
        return None
    try:
        return uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(status_code=404, detail="Restaurant not found")


def _my_restaurant(
    db: Session, owner_id: uuid.UUID, restaurant_id: str | None = None
) -> models.Restaurant:
    """The owner's restaurant. Without ``restaurant_id`` this is their
    first (oldest) outlet — the Phase 1/2 behaviour. With one, it is that
    outlet, and a foreign or unknown id answers 404."""
    q = db.query(models.Restaurant).filter(
        models.Restaurant.owner_id == owner_id
    )
    rid = _parse_restaurant_id(restaurant_id)
    if rid is not None:
        q = q.filter(models.Restaurant.id == rid)
    restaurant = q.order_by(models.Restaurant.created_at).first()
    if restaurant is None:
        raise HTTPException(
            status_code=404,
            detail="No restaurant yet — save your restaurant profile first",
        )
    return restaurant


def _my_category(
    db: Session,
    owner_id: uuid.UUID,
    category_id: uuid.UUID,
    restaurant_id: uuid.UUID | None = None,
) -> models.Category:
    q = (
        db.query(models.Category)
        .join(models.Restaurant)
        .filter(
            models.Category.id == category_id,
            models.Restaurant.owner_id == owner_id,
        )
    )
    if restaurant_id is not None:
        q = q.filter(models.Category.restaurant_id == restaurant_id)
    category = q.first()
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


def _my_item(
    db: Session,
    owner_id: uuid.UUID,
    item_id: uuid.UUID,
    restaurant_id: uuid.UUID | None = None,
) -> models.Item:
    q = (
        db.query(models.Item)
        .join(models.Category)
        .join(models.Restaurant)
        .filter(
            models.Item.id == item_id,
            models.Restaurant.owner_id == owner_id,
        )
    )
    if restaurant_id is not None:
        q = q.filter(models.Category.restaurant_id == restaurant_id)
    item = q.first()
    if item is None:
        raise HTTPException(status_code=404, detail="Item not found")
    return item


def _unique_slug(db: Session, want: str, exclude_id=None) -> str:
    """Return ``want`` if free, else ``want-2``, ``want-3``, ..."""
    slug = slugify(want)
    candidate = slug
    n = 2
    while True:
        q = db.query(models.Restaurant).filter(models.Restaurant.slug == candidate)
        if exclude_id is not None:
            q = q.filter(models.Restaurant.id != exclude_id)
        if q.first() is None:
            return candidate
        candidate = f"{slug}-{n}"
        n += 1


# ---------------------------------------------------------------- restaurant

@router.get("/restaurants/me", response_model=schemas.RestaurantOut)
def get_my_restaurant(
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    return _my_restaurant(db, parse_owner_id(user_id), restaurant_id)


@router.get("/restaurants/me/all", response_model=list[schemas.RestaurantOut])
def list_my_restaurants(
    user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)
):
    """All of the owner's outlets, oldest first — the outlet switcher."""
    return (
        db.query(models.Restaurant)
        .filter(models.Restaurant.owner_id == parse_owner_id(user_id))
        .order_by(models.Restaurant.created_at)
        .all()
    )


@router.post(
    "/restaurants/me/outlets", response_model=schemas.RestaurantOut, status_code=201
)
def create_outlet(
    body: schemas.RestaurantCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Open another outlet under the same owner. Each outlet has its own
    slug, menu, orders, QR and UPI ID."""
    owner_id = parse_owner_id(user_id)
    restaurant = models.Restaurant(
        owner_id=owner_id,
        slug=_unique_slug(db, body.slug or body.name),
        name=body.name,
        logo_url=body.logo_url,
        address=body.address,
        hours=body.hours,
        phone=body.phone,
        upi_id=body.upi_id,
        whatsapp_number=body.whatsapp_number,
    )
    db.add(restaurant)
    db.commit()
    db.refresh(restaurant)
    return restaurant


@router.put("/restaurants/me", response_model=schemas.RestaurantOut)
def upsert_my_restaurant(
    body: schemas.RestaurantCreate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    if restaurant_id is not None:
        restaurant = _my_restaurant(db, owner_id, restaurant_id)
    else:
        restaurant = (
            db.query(models.Restaurant)
            .filter(models.Restaurant.owner_id == owner_id)
            .order_by(models.Restaurant.created_at)
            .first()
        )
    want_slug = body.slug or body.name
    if restaurant is None:
        restaurant = models.Restaurant(
            owner_id=owner_id,
            slug=_unique_slug(db, want_slug),
            name=body.name,
            logo_url=body.logo_url,
            address=body.address,
            hours=body.hours,
            phone=body.phone,
            upi_id=body.upi_id,
            whatsapp_number=body.whatsapp_number,
        )
        db.add(restaurant)
    else:
        restaurant.slug = _unique_slug(db, want_slug, exclude_id=restaurant.id)
        restaurant.name = body.name
        restaurant.logo_url = body.logo_url
        restaurant.address = body.address
        restaurant.hours = body.hours
        restaurant.phone = body.phone
        restaurant.upi_id = body.upi_id
        restaurant.whatsapp_number = body.whatsapp_number
    db.commit()
    db.refresh(restaurant)
    return restaurant


# ---------------------------------------------------------------- categories

@router.get("/restaurants/me/categories", response_model=list[schemas.CategoryOut])
def list_categories(
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    return (
        db.query(models.Category)
        .filter(models.Category.restaurant_id == restaurant.id)
        .order_by(models.Category.sort_order, models.Category.created_at)
        .all()
    )


@router.post(
    "/restaurants/me/categories",
    response_model=schemas.CategoryOut,
    status_code=201,
)
def create_category(
    body: schemas.CategoryCreate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    top = (
        db.query(func.max(models.Category.sort_order))
        .filter(models.Category.restaurant_id == restaurant.id)
        .scalar()
    )
    category = models.Category(
        restaurant_id=restaurant.id,
        name=body.name,
        sort_order=(top or 0) + 1,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.put("/restaurants/me/categories/{category_id}", response_model=schemas.CategoryOut)
def update_category(
    category_id: uuid.UUID,
    body: schemas.CategoryUpdate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    category = _my_category(
        db, parse_owner_id(user_id), category_id, _parse_restaurant_id(restaurant_id)
    )
    if body.name is not None:
        category.name = body.name
    if body.sort_order is not None:
        category.sort_order = body.sort_order
    db.commit()
    db.refresh(category)
    return category


@router.delete("/restaurants/me/categories/{category_id}", status_code=204)
def delete_category(
    category_id: uuid.UUID,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    category = _my_category(
        db, parse_owner_id(user_id), category_id, _parse_restaurant_id(restaurant_id)
    )
    db.delete(category)
    db.commit()
    return None


@router.post("/restaurants/me/categories/{category_id}/move", response_model=schemas.CategoryOut)
def move_category(
    category_id: uuid.UUID,
    body: schemas.MoveIn,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    category = _my_category(
        db, owner_id, category_id, _parse_restaurant_id(restaurant_id)
    )
    siblings = (
        db.query(models.Category)
        .filter(models.Category.restaurant_id == category.restaurant_id)
        .order_by(models.Category.sort_order, models.Category.created_at)
        .all()
    )
    idx = next(i for i, c in enumerate(siblings) if c.id == category.id)
    swap = idx - 1 if body.direction == "up" else idx + 1
    if 0 <= swap < len(siblings):
        siblings[idx].sort_order, siblings[swap].sort_order = (
            siblings[swap].sort_order,
            siblings[idx].sort_order,
        )
        db.commit()
        db.refresh(category)
    return category


# ---------------------------------------------------------------- items

@router.get("/restaurants/me/items", response_model=list[schemas.ItemOut])
def list_items(
    category_id: uuid.UUID | None = None,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    q = (
        db.query(models.Item)
        .join(models.Category)
        .filter(models.Category.restaurant_id == restaurant.id)
    )
    if category_id is not None:
        _my_category(db, restaurant.owner_id, category_id)
        q = q.filter(models.Item.category_id == category_id)
    return q.order_by(models.Item.sort_order, models.Item.created_at).all()


@router.post("/restaurants/me/items", response_model=schemas.ItemOut, status_code=201)
def create_item(
    body: schemas.ItemCreate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    _my_category(
        db, owner_id, body.category_id, _parse_restaurant_id(restaurant_id)
    )
    top = (
        db.query(func.max(models.Item.sort_order))
        .filter(models.Item.category_id == body.category_id)
        .scalar()
    )
    item = models.Item(
        category_id=body.category_id,
        name=body.name,
        description=body.description,
        price_paise=body.price_paise,
        photo_url=body.photo_url,
        veg=body.veg,
        spice=body.spice,
        bestseller=body.bestseller,
        in_stock=body.in_stock,
        sort_order=(top or 0) + 1,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/restaurants/me/items/{item_id}", response_model=schemas.ItemOut)
def update_item(
    item_id: uuid.UUID,
    body: schemas.ItemUpdate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    rid = _parse_restaurant_id(restaurant_id)
    item = _my_item(db, owner_id, item_id, rid)
    if body.category_id is not None:
        _my_category(db, owner_id, body.category_id, rid)
        item.category_id = body.category_id
    for field in (
        "name", "description", "price_paise", "photo_url", "veg", "spice",
        "bestseller", "in_stock", "sort_order",
    ):
        value = getattr(body, field)
        if value is not None:
            setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/restaurants/me/items/{item_id}", status_code=204)
def delete_item(
    item_id: uuid.UUID,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    item = _my_item(
        db,
        parse_owner_id(user_id),
        item_id,
        _parse_restaurant_id(restaurant_id),
    )
    db.delete(item)
    db.commit()
    return None


@router.post("/restaurants/me/items/{item_id}/move", response_model=schemas.ItemOut)
def move_item(
    item_id: uuid.UUID,
    body: schemas.MoveIn,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    item = _my_item(
        db,
        parse_owner_id(user_id),
        item_id,
        _parse_restaurant_id(restaurant_id),
    )
    siblings = (
        db.query(models.Item)
        .filter(models.Item.category_id == item.category_id)
        .order_by(models.Item.sort_order, models.Item.created_at)
        .all()
    )
    idx = next(i for i, x in enumerate(siblings) if x.id == item.id)
    swap = idx - 1 if body.direction == "up" else idx + 1
    if 0 <= swap < len(siblings):
        siblings[idx].sort_order, siblings[swap].sort_order = (
            siblings[swap].sort_order,
            siblings[idx].sort_order,
        )
        db.commit()
        db.refresh(item)
    return item


# ---------------------------------------------------------------- analytics

@router.get("/restaurants/me/analytics", response_model=schemas.AnalyticsOut)
def get_analytics(
    days: int = 14,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    from datetime import datetime, timedelta, timezone

    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    days = max(1, min(days, 90))
    since = datetime.now(timezone.utc) - timedelta(days=days)

    dialect = db.bind.dialect.name
    if dialect == "sqlite":
        day_expr = func.strftime("%Y-%m-%d", models.MenuView.viewed_at)
    else:
        day_expr = func.to_char(models.MenuView.viewed_at, "YYYY-MM-DD")

    per_day = (
        db.query(day_expr.label("day"), func.count().label("views"))
        .filter(
            models.MenuView.restaurant_id == restaurant.id,
            models.MenuView.viewed_at >= since,
        )
        .group_by(day_expr)
        .order_by(day_expr)
        .all()
    )
    # Fill in zero-view days so the chart has no gaps.
    counts = {row.day: row.views for row in per_day}
    views_per_day = []
    for i in range(days):
        day = (since + timedelta(days=i + 1)).date().isoformat()
        views_per_day.append(schemas.ViewsPerDay(date=day, views=counts.get(day, 0)))

    most_viewed = (
        db.query(
            models.MenuView.item_id,
            models.Item.name,
            func.count().label("views"),
        )
        .join(models.Item, models.MenuView.item_id == models.Item.id)
        .filter(
            models.MenuView.restaurant_id == restaurant.id,
            models.MenuView.item_id.isnot(None),
            models.MenuView.viewed_at >= since,
        )
        .group_by(models.MenuView.item_id, models.Item.name)
        .order_by(desc("views"))
        .limit(5)
        .all()
    )
    total = (
        db.query(func.count())
        .filter(
            models.MenuView.restaurant_id == restaurant.id,
            models.MenuView.viewed_at >= since,
        )
        .scalar()
    )

    # ---- Analytics v2: best sellers, revenue per day, peak hours ----
    # Built from the orders table; cancelled orders never count.
    order_filter = [
        models.Order.restaurant_id == restaurant.id,
        models.Order.status != "cancelled",
        models.Order.created_at >= since,
    ]
    best_rows = (
        db.query(
            models.OrderItem.name,
            func.sum(models.OrderItem.quantity).label("qty"),
            func.sum(
                models.OrderItem.price_paise * models.OrderItem.quantity
            ).label("revenue"),
        )
        .join(models.Order, models.OrderItem.order_id == models.Order.id)
        .filter(*order_filter)
        .group_by(models.OrderItem.name)
        .order_by(desc("qty"))
        .limit(5)
        .all()
    )
    best_sellers = [
        schemas.BestSeller(
            name=row.name, qty=int(row.qty), revenue_paise=int(row.revenue)
        )
        for row in best_rows
    ]
    if dialect == "sqlite":
        rev_day_expr = func.strftime("%Y-%m-%d", models.Order.created_at)
        hour_expr = func.strftime("%H", models.Order.created_at)
    else:
        rev_day_expr = func.to_char(models.Order.created_at, "YYYY-MM-DD")
        hour_expr = func.extract("hour", models.Order.created_at)
    rev_rows = (
        db.query(
            rev_day_expr.label("day"),
            func.sum(models.Order.total_paise).label("revenue"),
            func.count().label("orders"),
        )
        .filter(*order_filter)
        .group_by(rev_day_expr)
        .order_by(rev_day_expr)
        .all()
    )
    rev_counts = {row.day: (row.revenue, row.orders) for row in rev_rows}
    revenue_per_day = []
    for i in range(days):
        day = (since + timedelta(days=i + 1)).date().isoformat()
        revenue, order_count = rev_counts.get(day, (0, 0))
        revenue_per_day.append(
            schemas.RevenuePerDay(
                date=day,
                revenue_paise=int(revenue or 0),
                orders=int(order_count),
            )
        )
    hour_rows = (
        db.query(hour_expr.label("hour"), func.count().label("orders"))
        .filter(*order_filter)
        .group_by(hour_expr)
        .all()
    )
    hour_counts = {int(row.hour): int(row.orders) for row in hour_rows}
    peak_hours = [
        schemas.PeakHour(hour=h, orders=hour_counts.get(h, 0)) for h in range(24)
    ]
    return schemas.AnalyticsOut(
        views_per_day=views_per_day,
        most_viewed=[
            schemas.MostViewedItem(item_id=row.item_id, name=row.name, views=row.views)
            for row in most_viewed
        ],
        total_views=total or 0,
        best_sellers=best_sellers,
        revenue_per_day=revenue_per_day,
        peak_hours=peak_hours,
    )


# ------------------------------------------------------------------- orders

def _my_order(
    db: Session,
    owner_id: uuid.UUID,
    order_id: uuid.UUID,
    restaurant_id: uuid.UUID | None = None,
) -> models.Order:
    q = (
        db.query(models.Order)
        .join(models.Restaurant)
        .filter(
            models.Order.id == order_id,
            models.Restaurant.owner_id == owner_id,
        )
    )
    if restaurant_id is not None:
        q = q.filter(models.Order.restaurant_id == restaurant_id)
    order = q.first()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.get("/restaurants/me/orders", response_model=list[schemas.OrderOut])
def list_orders(
    status: str | None = None,
    today: bool = False,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Owner's orders, newest first. ``status=active`` keeps only orders
    still being worked on (placed / preparing / ready); ``today=true``
    keeps only today's orders (for the history + takings view)."""
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    q = db.query(models.Order).filter(
        models.Order.restaurant_id == restaurant.id
    )
    if status == "active":
        q = q.filter(
            models.Order.status.in_(("placed", "preparing", "ready"))
        )
    elif status in models.ORDER_STATUSES:
        q = q.filter(models.Order.status == status)
    if today:
        start = datetime.now(timezone.utc).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        q = q.filter(models.Order.created_at >= start)
    orders = (
        q.order_by(desc(models.Order.created_at), desc(models.Order.number))
        .limit(200)
        .all()
    )
    return [_order_out(db, o) for o in orders]


@router.patch("/restaurants/me/orders/{order_id}", response_model=schemas.OrderOut)
def update_order(
    order_id: uuid.UUID,
    body: schemas.OrderStatusUpdate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Move an order along placed → preparing → ready → served (or cancel
    it), and/or confirm a UPI payment the customer marked as paid."""
    order = _my_order(
        db, parse_owner_id(user_id), order_id, _parse_restaurant_id(restaurant_id)
    )
    if body.status is not None:
        if order.status == "cancelled" and body.status != "cancelled":
            raise HTTPException(
                status_code=400, detail="A cancelled order cannot be reopened"
            )
        order.status = body.status
    if body.payment_status is not None:
        order.payment_status = body.payment_status
    db.commit()
    db.refresh(order)
    return _order_out(db, order)


# ------------------------------------------------------------------- combos

def _my_combo(
    db: Session,
    owner_id: uuid.UUID,
    combo_id: uuid.UUID,
    restaurant_id: uuid.UUID | None = None,
) -> models.Combo:
    q = (
        db.query(models.Combo)
        .join(models.Restaurant)
        .filter(
            models.Combo.id == combo_id,
            models.Restaurant.owner_id == owner_id,
        )
    )
    if restaurant_id is not None:
        q = q.filter(models.Combo.restaurant_id == restaurant_id)
    combo = q.first()
    if combo is None:
        raise HTTPException(status_code=404, detail="Combo not found")
    return combo


def _validate_combo_items(
    db: Session,
    owner_id: uuid.UUID,
    item_ids: list[uuid.UUID],
    restaurant_id: uuid.UUID | None = None,
) -> None:
    """Every item in a combo must belong to the owner's restaurant
    (and to the chosen outlet when one is given)."""
    if len(set(item_ids)) != len(item_ids):
        raise HTTPException(
            status_code=400, detail="A combo cannot repeat the same dish"
        )
    q = (
        db.query(models.Item.id)
        .join(models.Category)
        .join(models.Restaurant)
        .filter(
            models.Item.id.in_(item_ids),
            models.Restaurant.owner_id == owner_id,
        )
    )
    if restaurant_id is not None:
        q = q.filter(models.Category.restaurant_id == restaurant_id)
    found = q.count()
    if found != len(item_ids):
        raise HTTPException(
            status_code=400, detail="Every combo dish must be on your menu"
        )


@router.get("/restaurants/me/combos", response_model=list[schemas.ComboOut])
def list_combos(
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    return (
        db.query(models.Combo)
        .filter(models.Combo.restaurant_id == restaurant.id)
        .order_by(models.Combo.created_at)
        .all()
    )


@router.post(
    "/restaurants/me/combos", response_model=schemas.ComboOut, status_code=201
)
def create_combo(
    body: schemas.ComboCreate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    rid = _parse_restaurant_id(restaurant_id)
    restaurant = _my_restaurant(db, owner_id, restaurant_id)
    _validate_combo_items(db, owner_id, body.item_ids, rid)
    combo = models.Combo(
        restaurant_id=restaurant.id,
        name=body.name.strip(),
        item_ids=[str(i) for i in body.item_ids],
        price_paise=body.price_paise,
        active=body.active,
    )
    db.add(combo)
    db.commit()
    db.refresh(combo)
    return combo


@router.patch("/restaurants/me/combos/{combo_id}", response_model=schemas.ComboOut)
def update_combo(
    combo_id: uuid.UUID,
    body: schemas.ComboUpdate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    rid = _parse_restaurant_id(restaurant_id)
    combo = _my_combo(db, owner_id, combo_id, rid)
    if body.name is not None:
        combo.name = body.name.strip()
    if body.item_ids is not None:
        _validate_combo_items(db, owner_id, body.item_ids, rid)
        combo.item_ids = [str(i) for i in body.item_ids]
    if body.price_paise is not None:
        combo.price_paise = body.price_paise
    if body.active is not None:
        combo.active = body.active
    db.commit()
    db.refresh(combo)
    return combo


@router.delete("/restaurants/me/combos/{combo_id}", status_code=204)
def delete_combo(
    combo_id: uuid.UUID,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    combo = _my_combo(
        db, parse_owner_id(user_id), combo_id, _parse_restaurant_id(restaurant_id)
    )
    db.delete(combo)
    db.commit()
    return None


# ------------------------------------------------------------------ specials

@router.get("/restaurants/me/specials", response_model=list[schemas.SpecialOut])
def list_specials(
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Today's active specials for the owner's dishes (what the menu tab
    uses to show the special toggle state)."""
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    return (
        db.query(models.Special)
        .join(models.Item, models.Special.item_id == models.Item.id)
        .join(models.Category, models.Item.category_id == models.Category.id)
        .filter(
            models.Category.restaurant_id == restaurant.id,
            models.Special.active.is_(True),
            models.Special.date == date.today().isoformat(),
        )
        .all()
    )


@router.patch(
    "/restaurants/me/items/{item_id}/special", response_model=schemas.SpecialOut
)
def set_special(
    item_id: uuid.UUID,
    body: schemas.SpecialIn,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Mark a dish as today's special at a special price, or clear it
    (send ``special_price_paise: null``). The special only applies today."""
    item = _my_item(
        db,
        parse_owner_id(user_id),
        item_id,
        _parse_restaurant_id(restaurant_id),
    )
    today = date.today().isoformat()
    if body.special_price_paise is None:
        db.query(models.Special).filter(
            models.Special.item_id == item.id
        ).delete()
        db.commit()
        return schemas.SpecialOut(
            item_id=item.id, special_price_paise=0, active=False, date=today
        )
    special = (
        db.query(models.Special)
        .filter(models.Special.item_id == item.id)
        .first()
    )
    if special is None:
        special = models.Special(item_id=item.id)
        db.add(special)
    special.special_price_paise = body.special_price_paise
    special.active = True
    special.date = today
    db.commit()
    db.refresh(special)
    return special


# -------------------------------------------------------------------- staff
# Kitchen staff are created by the owner with a short PIN. They log in
# through /api/staff/login and can only see the ticket board.

@router.get("/restaurants/me/staff", response_model=list[schemas.StaffOut])
def list_staff(
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    return (
        db.query(models.Staff)
        .filter(models.Staff.restaurant_id == restaurant.id)
        .order_by(models.Staff.created_at)
        .all()
    )


@router.post(
    "/restaurants/me/staff", response_model=schemas.StaffOut, status_code=201
)
def create_staff(
    body: schemas.StaffCreate,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Add a kitchen staff member: a name + a 4–8 digit PIN. The PIN is
    stored only as a salted hash; it is shown to the owner once, at
    creation, and never again."""
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    name = body.name.strip()
    existing = (
        db.query(models.Staff)
        .filter(
            models.Staff.restaurant_id == restaurant.id,
            models.Staff.name.ilike(name),
        )
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=400, detail="A staff member with this name already exists"
        )
    salt, pin_hash = hash_pin(body.pin)
    staff = models.Staff(
        restaurant_id=restaurant.id,
        name=name,
        role="kitchen",
        pin_hash=pin_hash,
        pin_salt=salt,
    )
    db.add(staff)
    db.commit()
    db.refresh(staff)
    return staff


@router.delete("/restaurants/me/staff/{staff_id}", status_code=204)
def delete_staff(
    staff_id: uuid.UUID,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Remove a staff member. Their session token stops working at once."""
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    staff = (
        db.query(models.Staff)
        .filter(
            models.Staff.id == staff_id,
            models.Staff.restaurant_id == restaurant.id,
        )
        .first()
    )
    if staff is None:
        raise HTTPException(status_code=404, detail="Staff member not found")
    db.delete(staff)
    db.commit()
    return None


# -------------------------------------------------------------- translations
# Hindi (or any language) names/descriptions for dishes and categories.
# The owner writes them once per item; the public menu toggles EN/HI.

def _upsert_translation(
    db: Session,
    *,
    item_id: uuid.UUID | None = None,
    category_id: uuid.UUID | None = None,
    lang: str,
    name: str,
    description: str,
) -> models.MenuTranslation:
    q = db.query(models.MenuTranslation).filter(models.MenuTranslation.lang == lang)
    if item_id is not None:
        q = q.filter(models.MenuTranslation.item_id == item_id)
    else:
        q = q.filter(models.MenuTranslation.category_id == category_id)
    row = q.first()
    if row is None:
        row = models.MenuTranslation(
            item_id=item_id, category_id=category_id, lang=lang
        )
        db.add(row)
    row.name = name
    row.description = description
    db.commit()
    db.refresh(row)
    return row


def _restaurant_translations(
    db: Session, restaurant_id: uuid.UUID
) -> list[models.MenuTranslation]:
    """Every translation on one outlet's menu (dish + category rows)."""
    item_trans = (
        db.query(models.MenuTranslation)
        .join(models.Item, models.MenuTranslation.item_id == models.Item.id)
        .join(models.Category, models.Item.category_id == models.Category.id)
        .filter(models.Category.restaurant_id == restaurant_id)
        .all()
    )
    cat_trans = (
        db.query(models.MenuTranslation)
        .join(
            models.Category,
            models.MenuTranslation.category_id == models.Category.id,
        )
        .filter(models.Category.restaurant_id == restaurant_id)
        .all()
    )
    return item_trans + cat_trans


@router.get(
    "/restaurants/me/translations",
    response_model=list[schemas.TranslationOut],
)
def list_translations(
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id), restaurant_id)
    return _restaurant_translations(db, restaurant.id)


@router.put(
    "/restaurants/me/items/{item_id}/translation",
    response_model=schemas.TranslationOut,
)
def set_item_translation(
    item_id: uuid.UUID,
    body: schemas.TranslationIn,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    item = _my_item(
        db,
        parse_owner_id(user_id),
        item_id,
        _parse_restaurant_id(restaurant_id),
    )
    return _upsert_translation(
        db,
        item_id=item.id,
        lang=body.lang,
        name=body.name.strip(),
        description=body.description.strip(),
    )


@router.delete("/restaurants/me/items/{item_id}/translation", status_code=204)
def delete_item_translation(
    item_id: uuid.UUID,
    lang: str = "hi",
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    item = _my_item(
        db,
        parse_owner_id(user_id),
        item_id,
        _parse_restaurant_id(restaurant_id),
    )
    db.query(models.MenuTranslation).filter(
        models.MenuTranslation.item_id == item.id,
        models.MenuTranslation.lang == lang,
    ).delete()
    db.commit()
    return None


@router.put(
    "/restaurants/me/categories/{category_id}/translation",
    response_model=schemas.TranslationOut,
)
def set_category_translation(
    category_id: uuid.UUID,
    body: schemas.TranslationIn,
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    category = _my_category(
        db,
        parse_owner_id(user_id),
        category_id,
        _parse_restaurant_id(restaurant_id),
    )
    return _upsert_translation(
        db,
        category_id=category.id,
        lang=body.lang,
        name=body.name.strip(),
        description=body.description.strip(),
    )


@router.delete(
    "/restaurants/me/categories/{category_id}/translation", status_code=204
)
def delete_category_translation(
    category_id: uuid.UUID,
    lang: str = "hi",
    restaurant_id: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    category = _my_category(
        db,
        parse_owner_id(user_id),
        category_id,
        _parse_restaurant_id(restaurant_id),
    )
    db.query(models.MenuTranslation).filter(
        models.MenuTranslation.category_id == category.id,
        models.MenuTranslation.lang == lang,
    ).delete()
    db.commit()
    return None
