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
    created_at = Column(UTCDateTime(), server_default=func.now())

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
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(UTCDateTime(), server_default=func.now())

    category = relationship("Category", back_populates="items")

    __table_args__ = (
        CheckConstraint("veg IN ('veg', 'non-veg', 'egg')", name="ck_items_veg"),
        CheckConstraint("spice >= 0 AND spice <= 3", name="ck_items_spice"),
        CheckConstraint("price_paise >= 0", name="ck_items_price"),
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
