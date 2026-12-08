"""Public routes for MenuQR — no auth needed.

Anyone with a restaurant's slug can read its menu, log a view, fetch its
QR code, and place an order. Nothing here writes owner data. Order totals
are always computed server-side from the database — the client never sends
a price or a total.
"""
import io
import os
import uuid
from datetime import date
from urllib.parse import quote

import qrcode
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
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


def _today() -> str:
    # Specials are dated in UTC; a special counts only on its own day.
    return date.today().isoformat()


def _effective_price(db: Session, item: models.Item) -> int:
    """The price a customer actually pays: today's special price when one is
    active for the item, otherwise the menu price."""
    special = (
        db.query(models.Special)
        .filter(
            models.Special.item_id == item.id,
            models.Special.active.is_(True),
            models.Special.date == _today(),
        )
        .first()
    )
    if special is not None:
        return special.special_price_paise
    return item.price_paise


def _upi_pay_link(restaurant: models.Restaurant, total_paise: int) -> str | None:
    """upi:// deep link for the order total, or None when the owner has not
    set a UPI ID (then the customer pays at the counter)."""
    if not restaurant.upi_id:
        return None
    rupees = total_paise / 100
    amount = f"{rupees:.2f}".rstrip("0").rstrip(".")
    return (
        f"upi://pay?pa={quote(restaurant.upi_id)}"
        f"&pn={quote(restaurant.name)}&am={amount}&cu=INR"
    )


def _order_out(db: Session, order: models.Order) -> schemas.OrderOut:
    restaurant = (
        db.query(models.Restaurant)
        .filter(models.Restaurant.id == order.restaurant_id)
        .first()
    )
    return schemas.OrderOut(
        id=order.id,
        restaurant_id=order.restaurant_id,
        number=order.number,
        table_no=order.table_no,
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        status=order.status,
        payment_status=order.payment_status,
        total_paise=order.total_paise,
        upi_ref=order.upi_ref,
        created_at=order.created_at,
        items=[schemas.OrderItemOut.model_validate(i) for i in order.items],
        upi_pay_link=_upi_pay_link(restaurant, order.total_paise)
        if restaurant
        else None,
    )


def _qr_png(data: str) -> StreamingResponse:
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=2)
    qr.add_data(data)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return StreamingResponse(buf, media_type="image/png")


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
        restaurant=schemas.RestaurantPublicOut.model_validate(restaurant),
        categories=out_categories,
        combos=[
            schemas.ComboOut.model_validate(c)
            for c in db.query(models.Combo)
            .filter(
                models.Combo.restaurant_id == restaurant.id,
                models.Combo.active.is_(True),
            )
            .order_by(models.Combo.created_at)
            .all()
        ],
        specials=[
            schemas.SpecialOut.model_validate(s)
            for s in db.query(models.Special)
            .join(
                models.Item, models.Special.item_id == models.Item.id
            )
            .join(
                models.Category,
                models.Item.category_id == models.Category.id,
            )
            .filter(
                models.Category.restaurant_id == restaurant.id,
                models.Special.active.is_(True),
                models.Special.date == _today(),
            )
            .all()
        ],
        translations=[
            schemas.TranslationOut.model_validate(t)
            for t in _restaurant_translations(db, restaurant.id)
        ],
    )


def _restaurant_translations(
    db: Session, restaurant_id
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
    return _qr_png(url)


# -------------------------------------------------------------------- orders


@router.post("/r/{slug}/orders", response_model=schemas.OrderOut, status_code=201)
def create_order(
    slug: str, body: schemas.OrderCreate, db: Session = Depends(get_db)
):
    """Place a dine-in order. No auth — anyone at the table can order.

    Every line is re-priced from the database (today's special price when
    one is active, otherwise the menu price; combos at their fixed price),
    so a tampered request cannot change what the customer pays. Out-of-stock
    dishes and inactive combos are rejected.
    """
    restaurant = _public_restaurant(db, slug)

    lines = []  # (name, price_paise, quantity, note, item_id, combo_id)
    total = 0
    for line in body.items:
        if (line.item_id is None) == (line.combo_id is None):
            raise HTTPException(
                status_code=400,
                detail="Each order line needs exactly one of item_id / combo_id",
            )
        if line.item_id is not None:
            item = (
                db.query(models.Item)
                .join(models.Category)
                .filter(
                    models.Item.id == line.item_id,
                    models.Category.restaurant_id == restaurant.id,
                )
                .first()
            )
            if item is None:
                raise HTTPException(status_code=400, detail="Unknown dish in order")
            if not item.in_stock:
                raise HTTPException(
                    status_code=400,
                    detail=f"{item.name} is sold out right now",
                )
            price = _effective_price(db, item)
            lines.append((item.name, price, line.quantity, line.note, item.id, None))
        else:
            combo = (
                db.query(models.Combo)
                .filter(
                    models.Combo.id == line.combo_id,
                    models.Combo.restaurant_id == restaurant.id,
                )
                .first()
            )
            if combo is None:
                raise HTTPException(status_code=400, detail="Unknown combo in order")
            if not combo.active:
                raise HTTPException(
                    status_code=400,
                    detail=f"{combo.name} is not available right now",
                )
            lines.append(
                (combo.name, combo.price_paise, line.quantity, line.note, None, combo.id)
            )
        total += lines[-1][1] * line.quantity

    # Short per-restaurant order number for the kitchen ticket (#12).
    # Retried on a collision if two orders land at the same moment.
    order = None
    for _ in range(3):
        top = (
            db.query(func.max(models.Order.number))
            .filter(models.Order.restaurant_id == restaurant.id)
            .scalar()
        )
        order = models.Order(
            restaurant_id=restaurant.id,
            number=(top or 0) + 1,
            table_no=body.table_no,
            customer_name=body.customer_name.strip(),
            customer_phone=body.customer_phone.strip(),
            status="placed",
            payment_status=(
                "pending_verification" if body.upi_ref.strip() else "unpaid"
            ),
            total_paise=total,
            upi_ref=body.upi_ref.strip(),
        )
        db.add(order)
        try:
            db.flush()
            break
        except IntegrityError:
            db.rollback()
            order = None
    if order is None:
        raise HTTPException(status_code=500, detail="Could not place the order")

    for name, price, quantity, note, item_id, combo_id in lines:
        db.add(
            models.OrderItem(
                order_id=order.id,
                item_id=item_id,
                combo_id=combo_id,
                name=name,
                price_paise=price,
                quantity=quantity,
                note=note.strip(),
            )
        )
    db.commit()
    db.refresh(order)
    return _order_out(db, order)


@router.get("/r/{slug}/orders/{order_id}", response_model=schemas.OrderOut)
def get_order(slug: str, order_id: uuid.UUID, db: Session = Depends(get_db)):
    """A customer reads their own order's status. No auth — the order id
    (a UUID) is the only key, and it is only ever shown to the customer who
    placed the order."""
    restaurant = _public_restaurant(db, slug)
    order = (
        db.query(models.Order)
        .filter(
            models.Order.id == order_id,
            models.Order.restaurant_id == restaurant.id,
        )
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return _order_out(db, order)


@router.post("/r/{slug}/orders/{order_id}/upi-ref", response_model=schemas.OrderOut)
def submit_upi_ref(
    slug: str,
    order_id: uuid.UUID,
    body: schemas.UpiRefIn,
    db: Session = Depends(get_db),
):
    """After paying in their UPI app, the customer pastes the transaction
    reference. The order moves to "paid by UPI — to verify" until the owner
    confirms it in the dashboard."""
    restaurant = _public_restaurant(db, slug)
    order = (
        db.query(models.Order)
        .filter(
            models.Order.id == order_id,
            models.Order.restaurant_id == restaurant.id,
        )
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "cancelled":
        raise HTTPException(status_code=400, detail="This order was cancelled")
    order.upi_ref = body.upi_ref.strip()
    order.payment_status = "pending_verification"
    db.commit()
    db.refresh(order)
    return _order_out(db, order)


@router.get("/r/{slug}/orders/{order_id}/upi-qr")
def get_order_upi_qr(
    slug: str, order_id: uuid.UUID, db: Session = Depends(get_db)
):
    """QR code encoding the upi:// pay link for this order's total."""
    restaurant = _public_restaurant(db, slug)
    order = (
        db.query(models.Order)
        .filter(
            models.Order.id == order_id,
            models.Order.restaurant_id == restaurant.id,
        )
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    link = _upi_pay_link(restaurant, order.total_paise)
    if link is None:
        raise HTTPException(
            status_code=404,
            detail="UPI payments are not set up for this restaurant",
        )
    return _qr_png(link)
