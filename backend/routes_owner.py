"""Owner routes for MenuQR — everything behind a verified Supabase JWT.

Every route trusts only the JWT ``sub`` (the Supabase user id). A restaurant
belongs to exactly one owner; categories and items are reachable only through
a restaurant the caller owns. Unknown or foreign ids answer 404 so nothing
about other owners' data leaks.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

import models
import schemas
from auth import get_current_user_id, parse_owner_id
from database import get_db
from models import slugify

router = APIRouter()


def _my_restaurant(db: Session, owner_id: uuid.UUID) -> models.Restaurant:
    restaurant = (
        db.query(models.Restaurant)
        .filter(models.Restaurant.owner_id == owner_id)
        .first()
    )
    if restaurant is None:
        raise HTTPException(
            status_code=404,
            detail="No restaurant yet — save your restaurant profile first",
        )
    return restaurant


def _my_category(
    db: Session, owner_id: uuid.UUID, category_id: uuid.UUID
) -> models.Category:
    category = (
        db.query(models.Category)
        .join(models.Restaurant)
        .filter(
            models.Category.id == category_id,
            models.Restaurant.owner_id == owner_id,
        )
        .first()
    )
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


def _my_item(db: Session, owner_id: uuid.UUID, item_id: uuid.UUID) -> models.Item:
    item = (
        db.query(models.Item)
        .join(models.Category)
        .join(models.Restaurant)
        .filter(
            models.Item.id == item_id,
            models.Restaurant.owner_id == owner_id,
        )
        .first()
    )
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
    user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)
):
    return _my_restaurant(db, parse_owner_id(user_id))


@router.put("/restaurants/me", response_model=schemas.RestaurantOut)
def upsert_my_restaurant(
    body: schemas.RestaurantCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    restaurant = (
        db.query(models.Restaurant)
        .filter(models.Restaurant.owner_id == owner_id)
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
        )
        db.add(restaurant)
    else:
        restaurant.slug = _unique_slug(db, want_slug, exclude_id=restaurant.id)
        restaurant.name = body.name
        restaurant.logo_url = body.logo_url
        restaurant.address = body.address
        restaurant.hours = body.hours
        restaurant.phone = body.phone
    db.commit()
    db.refresh(restaurant)
    return restaurant


# ---------------------------------------------------------------- categories

@router.get("/restaurants/me/categories", response_model=list[schemas.CategoryOut])
def list_categories(
    user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id))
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id))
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    category = _my_category(db, parse_owner_id(user_id), category_id)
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    category = _my_category(db, parse_owner_id(user_id), category_id)
    db.delete(category)
    db.commit()
    return None


@router.post("/restaurants/me/categories/{category_id}/move", response_model=schemas.CategoryOut)
def move_category(
    category_id: uuid.UUID,
    body: schemas.MoveIn,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    category = _my_category(db, owner_id, category_id)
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    restaurant = _my_restaurant(db, parse_owner_id(user_id))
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    _my_category(db, owner_id, body.category_id)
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    owner_id = parse_owner_id(user_id)
    item = _my_item(db, owner_id, item_id)
    if body.category_id is not None:
        _my_category(db, owner_id, body.category_id)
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    item = _my_item(db, parse_owner_id(user_id), item_id)
    db.delete(item)
    db.commit()
    return None


@router.post("/restaurants/me/items/{item_id}/move", response_model=schemas.ItemOut)
def move_item(
    item_id: uuid.UUID,
    body: schemas.MoveIn,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    item = _my_item(db, parse_owner_id(user_id), item_id)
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
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    from datetime import datetime, timedelta, timezone

    restaurant = _my_restaurant(db, parse_owner_id(user_id))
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
    return schemas.AnalyticsOut(
        views_per_day=views_per_day,
        most_viewed=[
            schemas.MostViewedItem(item_id=row.item_id, name=row.name, views=row.views)
            for row in most_viewed
        ],
        total_views=total or 0,
    )
