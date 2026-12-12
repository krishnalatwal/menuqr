"""Public routes for MenuQR — no auth needed.

Anyone with a restaurant's slug can read its menu, log a view, fetch its
QR code, and place an order. Nothing here writes owner data. Order totals
are always computed server-side from the database — the client never sends
a price or a total.
"""
import io
import os
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

import qrcode
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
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


def _normalise_phone(phone: str) -> str:
    """One canonical form for a customer phone number, used as the
    loyalty key: digits only (spaces, dashes and a leading + dropped)."""
    return re.sub(r"\D", "", phone or "")


def _loyalty_state(
    db: Session, restaurant: models.Restaurant, phone: str
) -> dict:
    """Stamp counts for one phone number (or an empty state when there is
    no phone / no reward dish configured)."""
    empty = {
        "loyalty_stamps": None,
        "reward_available": False,
        "reward_dish_name": None,
        "reward_every": restaurant.reward_every,
    }
    reward_name = None
    if restaurant.reward_item_id is not None:
        reward_item = (
            db.query(models.Item)
            .filter(models.Item.id == restaurant.reward_item_id)
            .first()
        )
        reward_name = reward_item.name if reward_item else None
    if not phone:
        return {**empty, "reward_dish_name": reward_name}
    row = (
        db.query(models.Loyalty)
        .filter(
            models.Loyalty.restaurant_id == restaurant.id,
            models.Loyalty.phone == _normalise_phone(phone),
        )
        .first()
    )
    stamps = row.stamps if row else 0
    return {
        "loyalty_stamps": stamps,
        "reward_available": bool(
            reward_name and stamps >= restaurant.reward_every
        ),
        "reward_dish_name": reward_name,
        "reward_every": restaurant.reward_every,
    }


def _order_out(db: Session, order: models.Order) -> schemas.OrderOut:
    restaurant = (
        db.query(models.Restaurant)
        .filter(models.Restaurant.id == order.restaurant_id)
        .first()
    )
    loyalty = (
        _loyalty_state(db, restaurant, order.customer_phone)
        if restaurant
        else {
            "loyalty_stamps": None,
            "reward_available": False,
            "reward_dish_name": None,
            "reward_every": 5,
        }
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
        order_type=order.order_type,
        pickup_time=order.pickup_time,
        coupon_code=order.coupon_code,
        discount_paise=order.discount_paise,
        feedback=order.feedback,
        loyalty_stamps=loyalty["loyalty_stamps"],
        reward_available=loyalty["reward_available"],
        reward_dish_name=loyalty["reward_dish_name"],
        reward_every=loyalty["reward_every"],
    )


def _qr_png(data: str) -> Response:
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=2)
    qr.add_data(data)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    # A plain Response (with Content-Length) instead of a chunked
    # StreamingResponse: some browsers intermittently drop chunked image
    # bodies, which left blank squares on the printed table tents.
    return Response(buf.getvalue(), media_type="image/png")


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
        ratings=_rating_averages(db, restaurant.id),
    )


def _rating_averages(db: Session, restaurant_id) -> list[schemas.RatingAvg]:
    """Per-dish average stars for one outlet (only dishes with ratings)."""
    rows = (
        db.query(
            models.Rating.item_id,
            models.Item.name,
            func.avg(models.Rating.stars).label("avg"),
            func.count().label("count"),
        )
        .join(models.Item, models.Rating.item_id == models.Item.id)
        .join(models.Category, models.Item.category_id == models.Category.id)
        .filter(models.Category.restaurant_id == restaurant_id)
        .group_by(models.Rating.item_id, models.Item.name)
        .all()
    )
    return [
        schemas.RatingAvg(
            item_id=row.item_id,
            name=row.name,
            avg_stars=round(float(row.avg), 1),
            count=int(row.count),
        )
        for row in rows
    ]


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
def get_qr(slug: str, t: int | None = None, db: Session = Depends(get_db)):
    """QR for the menu link. With ``?t=4`` the QR encodes the table
    number, so a table's QR opens the menu with that table prefilled
    (used by the printable table tents)."""
    _public_restaurant(db, slug)
    if t is not None and not (1 <= t <= 999):
        raise HTTPException(status_code=400, detail="Table number must be 1–999")
    url = f"{PUBLIC_BASE_URL}/r/{slug}"
    if t is not None:
        url = f"{url}?t={t}"
    return _qr_png(url)


# -------------------------------------------------------------------- orders


@router.post("/r/{slug}/orders", response_model=schemas.OrderOut, status_code=201)
def create_order(
    slug: str, body: schemas.OrderCreate, db: Session = Depends(get_db)
):
    """Place a dine-in or takeaway order. No auth — anyone at the table
    can order.

    Every line is re-priced from the database (today's special price when
    one is active, otherwise the menu price; combos at their fixed price),
    so a tampered request cannot change what the customer pays. Out-of-stock
    dishes and inactive combos are rejected. Stock is decremented in the
    same transaction as the order, under a row lock on Postgres, so two
    orders landing at once cannot oversell the last plate. Coupons and
    loyalty rewards are validated and computed server-side too.
    """
    restaurant = _public_restaurant(db, slug)

    # --- dine-in vs takeaway ---
    if body.order_type == "dine_in":
        if body.table_no is None:
            raise HTTPException(
                status_code=400, detail="Please enter your table number."
            )
        table_no = body.table_no
        pickup_time = ""
    else:
        if body.pickup_minutes not in (15, 30, 45):
            raise HTTPException(
                status_code=400,
                detail="Pick a pickup time: 15, 30 or 45 minutes.",
            )
        table_no = None
        pickup_time = (
            datetime.now(timezone.utc)
            + timedelta(minutes=body.pickup_minutes)
        ).isoformat()

    # --- price the lines, checking stock as we go ---
    # ``needed`` tracks how much stock this order consumes per dish, so a
    # dish ordered twice (directly + inside a combo) is checked against
    # what is left after the first line, not the full stock.
    lines = []  # (name, price_paise, quantity, note, item_id, combo_id)
    subtotal = 0
    needed: dict[uuid.UUID, int] = {}
    item_cache: dict[uuid.UUID, models.Item | None] = {}

    def _item_for_line(item_id: uuid.UUID) -> models.Item | None:
        if item_id not in item_cache:
            q = (
                db.query(models.Item)
                .join(models.Category)
                .filter(
                    models.Item.id == item_id,
                    models.Category.restaurant_id == restaurant.id,
                )
            )
            # Row lock on Postgres so concurrent orders cannot oversell.
            # SQLite has no row locks (single-writer anyway) — skip it.
            if db.bind.dialect.name != "sqlite":
                q = q.with_for_update()
            item_cache[item_id] = q.first()
        return item_cache[item_id]

    def _check_stock(item: models.Item, qty: int) -> None:
        if item is None:
            raise HTTPException(status_code=400, detail="Unknown dish in order")
        if not item.in_stock:
            raise HTTPException(
                status_code=400,
                detail=f"{item.name} is sold out right now",
            )
        if item.stock_qty is not None:
            left = item.stock_qty - needed.get(item.id, 0)
            if left < qty:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Only {left} left of {item.name}"
                        if left > 0
                        else f"{item.name} is sold out right now"
                    ),
                )

    for line in body.items:
        if (line.item_id is None) == (line.combo_id is None):
            raise HTTPException(
                status_code=400,
                detail="Each order line needs exactly one of item_id / combo_id",
            )
        if line.item_id is not None:
            item = _item_for_line(line.item_id)
            _check_stock(item, line.quantity)
            needed[item.id] = needed.get(item.id, 0) + line.quantity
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
            # A combo consumes one of each of its dishes.
            for component_id in combo.item_ids:
                component = _item_for_line(uuid.UUID(str(component_id)))
                _check_stock(component, line.quantity)
                needed[component.id] = (
                    needed.get(component.id, 0) + line.quantity
                )
            lines.append(
                (combo.name, combo.price_paise, line.quantity, line.note, None, combo.id)
            )
        subtotal += lines[-1][1] * line.quantity

    # --- coupon (server-side, never trusted from the client) ---
    discount = 0
    coupon_code = ""
    if body.coupon_code.strip():
        coupon, discount = _coupon_discount(
            db, restaurant, body.coupon_code.strip(), subtotal
        )
        coupon_code = coupon.code

    # --- loyalty reward: a free dish, paid for with stamps ---
    reward_item = None
    loyalty_row = None
    if body.redeem_reward:
        phone = _normalise_phone(body.customer_phone)
        if not phone:
            raise HTTPException(
                status_code=400,
                detail="Add your phone number to use a loyalty reward.",
            )
        loyalty_row = (
            db.query(models.Loyalty)
            .filter(
                models.Loyalty.restaurant_id == restaurant.id,
                models.Loyalty.phone == phone,
            )
            .first()
        )
        if loyalty_row is None or loyalty_row.stamps < restaurant.reward_every:
            raise HTTPException(
                status_code=400,
                detail="You don't have a free dish waiting yet.",
            )
        if restaurant.reward_item_id is None:
            raise HTTPException(
                status_code=400,
                detail="This restaurant has not set a loyalty reward dish.",
            )
        reward_item = _item_for_line(restaurant.reward_item_id)
        _check_stock(reward_item, 1)
        needed[reward_item.id] = needed.get(reward_item.id, 0) + 1

    total = subtotal - discount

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
            table_no=table_no,
            customer_name=body.customer_name.strip(),
            customer_phone=body.customer_phone.strip(),
            status="placed",
            payment_status=(
                "pending_verification" if body.upi_ref.strip() else "unpaid"
            ),
            total_paise=total,
            upi_ref=body.upi_ref.strip(),
            order_type=body.order_type,
            pickup_time=pickup_time,
            coupon_code=coupon_code,
            discount_paise=discount,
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

    # Stock leaves the shelf only once the order row is secured.
    for item_id, qty in needed.items():
        item = item_cache[item_id]
        if item is not None and item.stock_qty is not None:
            item.stock_qty -= qty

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
    if reward_item is not None:
        db.add(
            models.OrderItem(
                order_id=order.id,
                item_id=reward_item.id,
                combo_id=None,
                name=reward_item.name,
                price_paise=0,
                quantity=1,
                note="Loyalty reward — free",
            )
        )
        loyalty_row.stamps -= restaurant.reward_every
        loyalty_row.rewards_earned += 1
    db.commit()
    db.refresh(order)
    return _order_out(db, order)


def _coupon_discount(
    db: Session, restaurant: models.Restaurant, code: str, subtotal: int
) -> tuple[models.Coupon, int]:
    """Validate a coupon against the database and compute the discount.
    Raises 400 with a plain-language reason when it cannot be used."""
    coupon = (
        db.query(models.Coupon)
        .filter(
            models.Coupon.restaurant_id == restaurant.id,
            func.upper(models.Coupon.code) == code.strip().upper(),
        )
        .first()
    )
    if coupon is None:
        raise HTTPException(
            status_code=400, detail=f"Coupon {code.strip().upper()} doesn't exist here."
        )
    if not coupon.active:
        raise HTTPException(
            status_code=400, detail=f"Coupon {coupon.code} is paused."
        )
    if coupon.expires_at and coupon.expires_at < _today():
        raise HTTPException(
            status_code=400, detail=f"Coupon {coupon.code} has expired."
        )
    if subtotal < coupon.min_order_paise:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Coupon {coupon.code} needs a minimum order of "
                f"₹{coupon.min_order_paise // 100}."
            ),
        )
    if coupon.discount_type == "percent":
        discount = subtotal * coupon.value // 100
    else:
        discount = coupon.value
    return coupon, min(discount, subtotal)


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


# ------------------------------------------------------------------ Phase 4

@router.post(
    "/r/{slug}/coupons/validate", response_model=schemas.CouponValidateOut
)
def validate_coupon(
    slug: str, body: schemas.CouponValidateIn, db: Session = Depends(get_db)
):
    """Check a coupon code against the cart subtotal before checkout.
    Never 400s for a bad code — it answers valid=false with the reason,
    so the cart can show it inline. The real discount is still computed
    server-side again at order time."""
    restaurant = _public_restaurant(db, slug)
    try:
        coupon, discount = _coupon_discount(
            db, restaurant, body.code, body.subtotal_paise
        )
    except HTTPException as e:
        return schemas.CouponValidateOut(
            valid=False,
            code=body.code.strip().upper(),
            discount_paise=0,
            message=e.detail if isinstance(e.detail, str) else "Invalid coupon",
        )
    return schemas.CouponValidateOut(
        valid=True,
        code=coupon.code,
        discount_paise=discount,
        message=f"Coupon {coupon.code} applied — you save ₹{discount / 100:g}.",
    )


@router.get("/r/{slug}/loyalty", response_model=schemas.LoyaltyOut)
def get_loyalty(slug: str, phone: str, db: Session = Depends(get_db)):
    """Stamp counts for one phone number — the cart uses this to offer a
    free reward dish at checkout. The phone is the customer's own, typed
    by them; the answer is only a stamp count, never another order."""
    restaurant = _public_restaurant(db, slug)
    phone = _normalise_phone(phone)
    row = (
        db.query(models.Loyalty)
        .filter(
            models.Loyalty.restaurant_id == restaurant.id,
            models.Loyalty.phone == phone,
        )
        .first()
    )
    stamps = row.stamps if row else 0
    reward_name = None
    if restaurant.reward_item_id is not None:
        reward_item = (
            db.query(models.Item)
            .filter(models.Item.id == restaurant.reward_item_id)
            .first()
        )
        reward_name = reward_item.name if reward_item else None
    return schemas.LoyaltyOut(
        phone=phone,
        stamps=stamps,
        rewards_earned=row.rewards_earned if row else 0,
        reward_available=bool(reward_name and stamps >= restaurant.reward_every),
        reward_dish_name=reward_name,
        reward_every=restaurant.reward_every,
    )


def _served_order(
    db: Session, slug: str, order_id: uuid.UUID
) -> tuple[models.Restaurant, models.Order]:
    """An order that exists and is served — ratings and feedback only
    open up once the food is actually served."""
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
    if order.status != "served":
        raise HTTPException(
            status_code=400,
            detail="You can leave feedback once your order is served.",
        )
    return restaurant, order


@router.post("/r/{slug}/orders/{order_id}/rate")
def rate_order(
    slug: str,
    order_id: uuid.UUID,
    body: schemas.RateIn,
    db: Session = Depends(get_db),
):
    """Rate the dishes on a served order, 1–5 stars each. Re-rating the
    same dish updates the same row — one rating per (order, dish)."""
    _, order = _served_order(db, slug, order_id)
    order_item_ids = {line.item_id for line in order.items if line.item_id}
    rated = 0
    for line in body.ratings:
        if line.item_id not in order_item_ids:
            raise HTTPException(
                status_code=400,
                detail="That dish wasn't on this order.",
            )
        row = (
            db.query(models.Rating)
            .filter(
                models.Rating.order_id == order.id,
                models.Rating.item_id == line.item_id,
            )
            .first()
        )
        if row is None:
            row = models.Rating(
                order_id=order.id, item_id=line.item_id, stars=line.stars
            )
            db.add(row)
        else:
            row.stars = line.stars
        rated += 1
    db.commit()
    return {"ok": True, "rated": rated}


@router.post(
    "/r/{slug}/orders/{order_id}/feedback", response_model=schemas.OrderOut
)
def leave_feedback(
    slug: str,
    order_id: uuid.UUID,
    body: schemas.FeedbackIn,
    db: Session = Depends(get_db),
):
    """A short comment after the order is served ("how was the food?").
    The owner reads it on the Orders tab."""
    _, order = _served_order(db, slug, order_id)
    order.feedback = body.comment.strip()
    db.commit()
    db.refresh(order)
    return _order_out(db, order)
