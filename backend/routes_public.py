"""Public routes for MenuQR — no auth needed.

Anyone with a restaurant's slug can read its menu, log a view, and fetch its
QR code. Nothing here writes owner data.
"""
import io
import os
import uuid

import qrcode
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

import models
import schemas
from database import get_db

router = APIRouter()

PUBLIC_BASE_URL = os.environ.get("PUBLIC_BASE_URL", "http://localhost:5173").rstrip("/")


def _public_restaurant(db: Session, slug: str) -> models.Restaurant:
    restaurant = (
        db.query(models.Restaurant)
        .filter(models.Restaurant.slug == slug)
        .first()
    )
    if restaurant is None:
        raise HTTPException(status_code=404, detail="Menu not found")
    return restaurant


@router.get("/r/{slug}", response_model=schemas.PublicMenuOut)
def get_public_menu(slug: str, db: Session = Depends(get_db)):
    restaurant = _public_restaurant(db, slug)
    categories = (
        db.query(models.Category)
        .filter(models.Category.restaurant_id == restaurant.id)
        .order_by(models.Category.sort_order, models.Category.created_at)
        .all()
    )
    out_categories = []
    for category in categories:
        items = (
            db.query(models.Item)
            .filter(models.Item.category_id == category.id)
            .order_by(models.Item.sort_order, models.Item.created_at)
            .all()
        )
        out_categories.append(
            schemas.CategoryWithItems(
                id=category.id,
                restaurant_id=category.restaurant_id,
                name=category.name,
                sort_order=category.sort_order,
                items=[schemas.ItemOut.model_validate(item) for item in items],
            )
        )
    return schemas.PublicMenuOut(
        restaurant=schemas.RestaurantOut.model_validate(restaurant),
        categories=out_categories,
    )


@router.post("/r/{slug}/view")
def log_view(
    slug: str, body: schemas.ViewLogIn, db: Session = Depends(get_db)
):
    restaurant = _public_restaurant(db, slug)
    if body.item_id is not None:
        item = (
            db.query(models.Item)
            .join(models.Category)
            .filter(
                models.Item.id == body.item_id,
                models.Category.restaurant_id == restaurant.id,
            )
            .first()
        )
        if item is None:
            raise HTTPException(status_code=400, detail="Item does not belong to this menu")
    db.add(models.MenuView(restaurant_id=restaurant.id, item_id=body.item_id))
    db.commit()
    return {"ok": True}


@router.get("/r/{slug}/qr")
def get_qr(slug: str, db: Session = Depends(get_db)):
    _public_restaurant(db, slug)
    url = f"{PUBLIC_BASE_URL}/r/{slug}"
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={"Content-Disposition": f'inline; filename="{slug}-qr.png"'},
    )
