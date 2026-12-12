"""SQLAlchemy models for MenuQR.

Auth lives in Supabase: there is no local users table. A restaurant owner's
identity is the Supabase Auth user id (a UUID) stored in
``restaurants.owner_id``. Customers never have accounts.

Prices are stored in paise (integer) to avoid float rounding; the frontend
formats them as rupees. Veg flags are 'veg' | 'non-veg' | 'egg'; spice is
0 (none) to 3 (fiery).
"""
import re
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import relationship

from database import Base, UTCDateTime

VEG_CHOICES = ("veg", "non-veg", "egg")


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or "restaurant"


class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id = Column(Uuid, nullable=False, index=True)  # Supabase Auth user id
    slug = Column(String, nullable=False, unique=True, index=True)
    name = Column(String, nullable=False)
    logo_url = Column(String, default="")
    address = Column(String, default="")
    hours = Column(String, default="")
    phone = Column(String, default="")
    # The owner's UPI ID (e.g. name@okhdfcbank). Customers pay the owner
    # directly via UPI — no gateway, no commission. Shown on the public menu
    # so the customer can pay; empty means "pay at the counter".
    upi_id = Column(String, default="")
    # WhatsApp number (digits, e.g. 919876543210) the owner wants new-order
    # alerts sent to via a free wa.me link. Empty means no alerts.
    whatsapp_number = Column(String, default="")
    # Phase 4: the loyalty reward — the dish a customer gets free every
    # ``reward_every`` served orders (see Loyalty). Null = no reward set.
    reward_item_id = Column(
        Uuid, ForeignKey("items.id", ondelete="SET NULL"), nullable=True
    )
    reward_every = Column(Integer, nullable=False, default=5)
    created_at = Column(UTCDateTime(), server_default=func.now())

    __table_args__ = (
        CheckConstraint(
            "reward_every >= 1 AND reward_every <= 20",
            name="ck_restaurants_reward_every",
        ),
    )

    categories = relationship(
        "Category", back_populates="restaurant", cascade="all, delete-orphan"
    )
    views = relationship(
        "MenuView", back_populates="restaurant", cascade="all, delete-orphan"
    )
    orders = relationship(
        "Order", back_populates="restaurant", cascade="all, delete-orphan"
    )
    combos = relationship(
        "Combo", back_populates="restaurant", cascade="all, delete-orphan"
    )


class Category(Base):
    __tablename__ = "categories"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String, nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(UTCDateTime(), server_default=func.now())

    restaurant = relationship("Restaurant", back_populates="categories")
    items = relationship(
        "Item", back_populates="category", cascade="all, delete-orphan"
    )


class Item(Base):
    __tablename__ = "items"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    category_id = Column(
        Uuid, ForeignKey("categories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String, nullable=False)
    description = Column(Text, default="")
    price_paise = Column(Integer, nullable=False, default=0)
    photo_url = Column(String, default="")
    veg = Column(String, nullable=False, default="veg")
    spice = Column(Integer, nullable=False, default=0)
    bestseller = Column(Boolean, nullable=False, default=False)
    in_stock = Column(Boolean, nullable=False, default=True)
    # Phase 4: stock on hand. None means unlimited (the Phase 1–3
    # behaviour). At 0 the dish shows sold out on the public menu and
    # cannot be ordered. The dashboard warns when stock runs low.
    stock_qty = Column(Integer, nullable=True, default=None)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(UTCDateTime(), server_default=func.now())

    category = relationship("Category", back_populates="items")

    __table_args__ = (
        CheckConstraint("veg IN ('veg', 'non-veg', 'egg')", name="ck_items_veg"),
        CheckConstraint("spice >= 0 AND spice <= 3", name="ck_items_spice"),
        CheckConstraint("price_paise >= 0", name="ck_items_price"),
        CheckConstraint(
            "stock_qty IS NULL OR stock_qty >= 0", name="ck_items_stock_qty"
        ),
    )


class MenuView(Base):
    __tablename__ = "menu_views"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_id = Column(
        Uuid, ForeignKey("items.id", ondelete="SET NULL"), nullable=True, index=True
    )
    viewed_at = Column(UTCDateTime(), server_default=func.now())

    restaurant = relationship("Restaurant", back_populates="views")


# ------------------------------------------------------------------ Phase 2

ORDER_STATUSES = ("placed", "preparing", "ready", "served", "cancelled")
PAYMENT_STATUSES = ("unpaid", "pending_verification", "verified")


class Order(Base):
    """A dine-in order placed from the public menu (no customer account).

    Prices are snapshotted onto OrderItem rows at creation, so later menu
    edits never rewrite an order's total. ``number`` is a short human
    readable per-restaurant sequence (Order #12) for the kitchen ticket.
    ``payment_status`` tracks UPI: a customer who pastes a UPI ref moves
    the order to ``pending_verification`` until the owner confirms it.
    """

    __tablename__ = "orders"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    number = Column(Integer, nullable=False, default=0)
    table_no = Column(Integer, nullable=True)
    customer_name = Column(String, default="")
    customer_phone = Column(String, default="")
    status = Column(String, nullable=False, default="placed")
    payment_status = Column(String, nullable=False, default="unpaid")
    total_paise = Column(Integer, nullable=False, default=0)
    upi_ref = Column(String, default="")
    # Phase 4: dine-in (table) or takeaway (pickup time). ``pickup_time``
    # is the ISO datetime the takeaway order should be ready by.
    order_type = Column(String, nullable=False, default="dine_in")
    pickup_time = Column(String, nullable=False, default="")
    # Phase 4: coupon applied at checkout — the code and the discount
    # actually given (computed server-side, never trusted from the client).
    coupon_code = Column(String, nullable=False, default="")
    discount_paise = Column(Integer, nullable=False, default=0)
    # Phase 4: short comment left by the customer after the order is served.
    feedback = Column(Text, nullable=False, default="")
    created_at = Column(UTCDateTime(), server_default=func.now())

    restaurant = relationship("Restaurant", back_populates="orders")
    items = relationship(
        "OrderItem", back_populates="order", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('placed', 'preparing', 'ready', 'served', 'cancelled')",
            name="ck_orders_status",
        ),
        CheckConstraint(
            "payment_status IN ('unpaid', 'pending_verification', 'verified')",
            name="ck_orders_payment_status",
        ),
        CheckConstraint("total_paise >= 0", name="ck_orders_total"),
        CheckConstraint(
            "order_type IN ('dine_in', 'takeaway')", name="ck_orders_type"
        ),
        CheckConstraint("discount_paise >= 0", name="ck_orders_discount"),
        UniqueConstraint(
            "restaurant_id", "number", name="uq_orders_restaurant_number"
        ),
    )


class OrderItem(Base):
    """One line of an order — a dish or a combo, with the price and name as
    they were at order time. Exactly one of ``item_id`` / ``combo_id`` is set.
    """

    __tablename__ = "order_items"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    order_id = Column(
        Uuid, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_id = Column(
        Uuid, ForeignKey("items.id", ondelete="SET NULL"), nullable=True
    )
    combo_id = Column(
        Uuid, ForeignKey("combos.id", ondelete="SET NULL"), nullable=True
    )
    name = Column(String, nullable=False)
    price_paise = Column(Integer, nullable=False, default=0)
    quantity = Column(Integer, nullable=False, default=1)
    note = Column(String, default="")

    order = relationship("Order", back_populates="items")

    __table_args__ = (
        CheckConstraint("quantity >= 1 AND quantity <= 20", name="ck_order_items_qty"),
        CheckConstraint("price_paise >= 0", name="ck_order_items_price"),
    )


class Combo(Base):
    """A fixed-price bundle of 2–3 dishes, shown as one card on the menu."""

    __tablename__ = "combos"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String, nullable=False)
    # List of item UUIDs (stored as strings) that make up the combo.
    item_ids = Column(JSON, nullable=False, default=list)
    price_paise = Column(Integer, nullable=False, default=0)
    active = Column(Boolean, nullable=False, default=True)
    created_at = Column(UTCDateTime(), server_default=func.now())

    restaurant = relationship("Restaurant", back_populates="combos")

    __table_args__ = (
        CheckConstraint("price_paise >= 0", name="ck_combos_price"),
    )


class Special(Base):
    """Today's special price for one dish. One row per item; ``date`` is the
    YYYY-MM-DD day the special applies to. A special only counts when
    ``active`` is true and ``date`` is today.
    """

    __tablename__ = "specials"

    item_id = Column(
        Uuid, ForeignKey("items.id", ondelete="CASCADE"), primary_key=True
    )
    special_price_paise = Column(Integer, nullable=False, default=0)
    active = Column(Boolean, nullable=False, default=True)
    date = Column(String, nullable=False, default="")

    __table_args__ = (
        CheckConstraint(
            "special_price_paise >= 0", name="ck_specials_price"
        ),
    )


# ------------------------------------------------------------------ Phase 3

class Staff(Base):
    """Kitchen staff for one outlet. The owner creates them with a short
    numeric PIN (stored as a PBKDF2 hash — never plaintext). Staff log in
    with the outlet slug + their name + PIN and get a short-lived signed
    session token that only opens the kitchen ticket board: they can advance
    an order placed → preparing → ready, nothing else.
    """

    __tablename__ = "staff"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String, nullable=False)
    role = Column(String, nullable=False, default="kitchen")
    pin_hash = Column(String, nullable=False)
    pin_salt = Column(String, nullable=False)
    created_at = Column(UTCDateTime(), server_default=func.now())

    restaurant = relationship("Restaurant", back_populates="staff")


# Back-reference from Restaurant (defined after Staff so the name exists).
Restaurant.staff = relationship(
    "Staff", back_populates="restaurant", cascade="all, delete-orphan"
)


class MenuTranslation(Base):
    """A dish or category name in another language (``lang`` is a two-letter
    code, e.g. ``hi`` for Hindi). Exactly one of ``item_id`` /
    ``category_id`` is set. The public menu shows the translation when the
    customer picks that language, falling back to the English name.
    """

    __tablename__ = "menu_translations"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    item_id = Column(
        Uuid, ForeignKey("items.id", ondelete="CASCADE"), nullable=True, index=True
    )
    category_id = Column(
        Uuid, ForeignKey("categories.id", ondelete="CASCADE"), nullable=True, index=True
    )
    lang = Column(String, nullable=False, default="hi")
    name = Column(String, nullable=False, default="")
    description = Column(Text, default="")
    created_at = Column(UTCDateTime(), server_default=func.now())

    __table_args__ = (
        CheckConstraint(
            "(item_id IS NOT NULL AND category_id IS NULL)"
            " OR (item_id IS NULL AND category_id IS NOT NULL)",
            name="ck_translation_one_target",
        ),
    )


# ------------------------------------------------------------------ Phase 4

class Rating(Base):
    """A customer's 1–5 star rating for one dish on one served order.
    One rating per (order, dish) — re-rating updates the same row. The
    public menu shows the per-dish average; the dashboard shows the same
    numbers per dish."""

    __tablename__ = "ratings"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    order_id = Column(
        Uuid, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_id = Column(
        Uuid, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    stars = Column(Integer, nullable=False)
    created_at = Column(UTCDateTime(), server_default=func.now())

    __table_args__ = (
        CheckConstraint("stars >= 1 AND stars <= 5", name="ck_ratings_stars"),
        UniqueConstraint("order_id", "item_id", name="uq_ratings_order_item"),
    )


class Coupon(Base):
    """A discount code for one outlet. ``discount_type`` is ``percent``
    (value 1–100) or ``flat`` (value in paise). ``min_order_paise`` is the
    smallest subtotal the code applies to; ``expires_at`` is a YYYY-MM-DD
    date (empty = never expires). Validation is server-side at order time.
    """

    __tablename__ = "coupons"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code = Column(String, nullable=False)
    discount_type = Column(String, nullable=False, default="percent")
    value = Column(Integer, nullable=False, default=0)
    min_order_paise = Column(Integer, nullable=False, default=0)
    expires_at = Column(String, nullable=False, default="")
    active = Column(Boolean, nullable=False, default=True)
    created_at = Column(UTCDateTime(), server_default=func.now())

    __table_args__ = (
        CheckConstraint(
            "discount_type IN ('percent', 'flat')", name="ck_coupons_type"
        ),
        CheckConstraint("value >= 1", name="ck_coupons_value"),
        CheckConstraint(
            "min_order_paise >= 0", name="ck_coupons_min_order"
        ),
        UniqueConstraint("restaurant_id", "code", name="uq_coupons_restaurant_code"),
    )


class Loyalty(Base):
    """One row per customer phone number per outlet. A stamp is earned for
    every order the owner marks served. At ``reward_every`` stamps the
    customer can redeem a free reward dish at checkout (the dish is picked
    by the owner on the restaurant row); redeeming spends ``reward_every``
    stamps and bumps ``rewards_earned``."""

    __tablename__ = "loyalty"

    id = Column(Uuid, primary_key=True, default=uuid.uuid4)
    restaurant_id = Column(
        Uuid, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    phone = Column(String, nullable=False)
    stamps = Column(Integer, nullable=False, default=0)
    rewards_earned = Column(Integer, nullable=False, default=0)
    created_at = Column(UTCDateTime(), server_default=func.now())

    __table_args__ = (
        CheckConstraint("stamps >= 0", name="ck_loyalty_stamps"),
        CheckConstraint(
            "rewards_earned >= 0", name="ck_loyalty_rewards"
        ),
        UniqueConstraint(
            "restaurant_id", "phone", name="uq_loyalty_restaurant_phone"
        ),
    )
