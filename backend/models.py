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
    String,
    Text,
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
    created_at = Column(UTCDateTime(), server_default=func.now())

    categories = relationship(
        "Category", back_populates="restaurant", cascade="all, delete-orphan"
    )
    views = relationship(
        "MenuView", back_populates="restaurant", cascade="all, delete-orphan"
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
