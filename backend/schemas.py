"""Pydantic schemas for MenuQR (request/response shapes)."""
import uuid
from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class RestaurantBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: Optional[str] = Field(default=None, max_length=120)
    logo_url: str = ""
    address: str = ""
    hours: str = ""
    phone: str = ""
    # Owner's UPI ID for direct customer payments (no gateway). Public, so
    # the menu page can build the pay link.
    upi_id: str = Field(default="", max_length=120)


class RestaurantCreate(RestaurantBase):
    # WhatsApp number for free wa.me new-order alerts (e.g. 919876543210).
    # Owner-only — it is NOT part of the public menu shape.
    whatsapp_number: str = Field(default="", max_length=20)


class RestaurantUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    slug: Optional[str] = Field(default=None, max_length=120)
    logo_url: Optional[str] = None
    address: Optional[str] = None
    hours: Optional[str] = None
    phone: Optional[str] = None
    upi_id: Optional[str] = Field(default=None, max_length=120)
    whatsapp_number: Optional[str] = Field(default=None, max_length=20)


class RestaurantOut(RestaurantBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID
    created_at: Optional[datetime] = None
    # Owner-only fields (never served on the public menu).
    whatsapp_number: str = ""


class RestaurantPublicOut(RestaurantBase):
    """The restaurant shape served on the public menu: no owner id, no
    WhatsApp number — only what a customer needs to see."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: Optional[datetime] = None


class CategoryBase(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    sort_order: Optional[int] = None


class CategoryOut(CategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    restaurant_id: uuid.UUID
    sort_order: int


class ItemBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    price_paise: int = Field(default=0, ge=0)
    photo_url: str = ""
    veg: Literal["veg", "non-veg", "egg"] = "veg"
    spice: int = Field(default=0, ge=0, le=3)
    bestseller: bool = False
    in_stock: bool = True


class ItemCreate(ItemBase):
    category_id: uuid.UUID


class ItemUpdate(BaseModel):
    category_id: Optional[uuid.UUID] = None
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = None
    price_paise: Optional[int] = Field(default=None, ge=0)
    photo_url: Optional[str] = None
    veg: Optional[Literal["veg", "non-veg", "egg"]] = None
    spice: Optional[int] = Field(default=None, ge=0, le=3)
    bestseller: Optional[bool] = None
    in_stock: Optional[bool] = None
    sort_order: Optional[int] = None


class ItemOut(ItemBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    category_id: uuid.UUID
    sort_order: int


class CategoryWithItems(CategoryOut):
    items: List[ItemOut] = []


# ------------------------------------------------------------------ Phase 2

class ComboBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    item_ids: List[uuid.UUID] = Field(min_length=2, max_length=3)
    price_paise: int = Field(default=0, ge=0)
    active: bool = True


class ComboCreate(ComboBase):
    pass


class ComboUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    item_ids: Optional[List[uuid.UUID]] = Field(default=None, min_length=2, max_length=3)
    price_paise: Optional[int] = Field(default=None, ge=0)
    active: Optional[bool] = None


class ComboOut(ComboBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    restaurant_id: uuid.UUID
    created_at: Optional[datetime] = None


class SpecialIn(BaseModel):
    # Set a special price for today; null clears the special.
    special_price_paise: Optional[int] = Field(default=None, ge=0)


class SpecialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    item_id: uuid.UUID
    special_price_paise: int
    active: bool
    date: str


class OrderItemIn(BaseModel):
    # Exactly one of item_id / combo_id must be set.
    item_id: Optional[uuid.UUID] = None
    combo_id: Optional[uuid.UUID] = None
    quantity: int = Field(default=1, ge=1, le=20)
    note: str = Field(default="", max_length=200)


class OrderCreate(BaseModel):
    table_no: int = Field(ge=1, le=999)
    customer_name: str = Field(default="", max_length=80)
    customer_phone: str = Field(default="", max_length=20)
    upi_ref: str = Field(default="", max_length=40)
    items: List[OrderItemIn] = Field(min_length=1, max_length=20)


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    order_id: uuid.UUID
    item_id: Optional[uuid.UUID] = None
    combo_id: Optional[uuid.UUID] = None
    name: str
    price_paise: int
    quantity: int
    note: str = ""


ORDER_STATUSES = ("placed", "preparing", "ready", "served", "cancelled")
PAYMENT_STATUSES = ("unpaid", "pending_verification", "verified")


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    restaurant_id: uuid.UUID
    number: int = 0
    table_no: Optional[int] = None
    customer_name: str = ""
    customer_phone: str = ""
    status: str = "placed"
    payment_status: str = "unpaid"
    total_paise: int = 0
    upi_ref: str = ""
    created_at: Optional[datetime] = None
    items: List[OrderItemOut] = []
    # UPI deep link for this order's total (only when the owner set a UPI ID).
    upi_pay_link: Optional[str] = None


class OrderStatusUpdate(BaseModel):
    status: Optional[Literal["placed", "preparing", "ready", "served", "cancelled"]] = None
    payment_status: Optional[Literal["unpaid", "pending_verification", "verified"]] = None


class UpiRefIn(BaseModel):
    upi_ref: str = Field(min_length=1, max_length=40)


class PublicMenuOut(BaseModel):
    restaurant: RestaurantPublicOut
    categories: List[CategoryWithItems] = []
    combos: List[ComboOut] = []
    specials: List[SpecialOut] = []
    translations: List["TranslationOut"] = []


class ViewLogIn(BaseModel):
    item_id: Optional[uuid.UUID] = None


class ViewsPerDay(BaseModel):
    date: str
    views: int


class MostViewedItem(BaseModel):
    item_id: uuid.UUID
    name: str
    views: int


class BestSeller(BaseModel):
    name: str
    qty: int
    revenue_paise: int


class RevenuePerDay(BaseModel):
    date: str
    revenue_paise: int
    orders: int


class PeakHour(BaseModel):
    hour: int
    orders: int


class AnalyticsOut(BaseModel):
    views_per_day: List[ViewsPerDay] = []
    most_viewed: List[MostViewedItem] = []
    total_views: int = 0
    # Analytics v2 — built from the orders table (cancelled orders excluded).
    best_sellers: List[BestSeller] = []
    revenue_per_day: List[RevenuePerDay] = []
    peak_hours: List[PeakHour] = []


class MoveIn(BaseModel):
    direction: Literal["up", "down"]


# ------------------------------------------------------------------ Phase 3

class StaffCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    # Short numeric PIN the staff member types on the kitchen board.
    pin: str = Field(min_length=4, max_length=8, pattern=r"^\d{4,8}$")


class StaffOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    restaurant_id: uuid.UUID
    name: str
    role: str = "kitchen"
    created_at: Optional[datetime] = None


class StaffLoginIn(BaseModel):
    slug: str = Field(min_length=1, max_length=120)
    name: str = Field(min_length=1, max_length=80)
    pin: str = Field(min_length=4, max_length=8)


class StaffLoginOut(BaseModel):
    token: str
    staff_name: str
    restaurant_id: uuid.UUID
    restaurant_name: str
    slug: str


class StaffOrderStatusUpdate(BaseModel):
    # Kitchen staff move orders forward only: placed → preparing → ready.
    status: Literal["preparing", "ready"]


class TranslationIn(BaseModel):
    lang: str = Field(default="hi", min_length=2, max_length=5)
    name: str = Field(default="", max_length=120)
    description: str = Field(default="", max_length=500)


class TranslationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    item_id: Optional[uuid.UUID] = None
    category_id: Optional[uuid.UUID] = None
    lang: str
    name: str
    description: str = ""
