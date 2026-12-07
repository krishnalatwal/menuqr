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


class RestaurantCreate(RestaurantBase):
    pass


class RestaurantUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    slug: Optional[str] = Field(default=None, max_length=120)
    logo_url: Optional[str] = None
    address: Optional[str] = None
    hours: Optional[str] = None
    phone: Optional[str] = None


class RestaurantOut(RestaurantBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID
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


class PublicMenuOut(BaseModel):
    restaurant: RestaurantOut
    categories: List[CategoryWithItems] = []


class ViewLogIn(BaseModel):
    item_id: Optional[uuid.UUID] = None


class ViewsPerDay(BaseModel):
    date: str
    views: int


class MostViewedItem(BaseModel):
    item_id: uuid.UUID
    name: str
    views: int


class AnalyticsOut(BaseModel):
    views_per_day: List[ViewsPerDay] = []
    most_viewed: List[MostViewedItem] = []
    total_views: int = 0


class MoveIn(BaseModel):
    direction: Literal["up", "down"]
