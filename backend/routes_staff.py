"""Kitchen-staff routes for MenuQR — the ticket board only.

Staff log in with the outlet slug + their name + PIN and receive a
short-lived signed token (see staff_auth). With that token they can list
the outlet's active orders and advance them placed → preparing → ready.
They cannot serve orders, verify payments, cancel, or touch anything else:
every other route answers 401/404 for a staff token because staff tokens
are only accepted here.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session

import models
import schemas
from database import get_db
from routes_public import _order_out
from staff_auth import get_current_staff, hash_pin, issue_staff_token, verify_pin

router = APIRouter()


@router.post("/staff/login", response_model=schemas.StaffLoginOut)
def staff_login(body: schemas.StaffLoginIn, db: Session = Depends(get_db)):
    """Kitchen login: outlet slug + staff name + PIN → signed session token."""
    restaurant = (
        db.query(models.Restaurant)
        .filter(models.Restaurant.slug == body.slug.strip().lower())
        .first()
    )
    if restaurant is None:
        raise HTTPException(status_code=401, detail="Unknown outlet or staff member")
    staff = (
        db.query(models.Staff)
        .filter(
            models.Staff.restaurant_id == restaurant.id,
            models.Staff.name.ilike(body.name.strip()),
        )
        .first()
    )
    if staff is None or not verify_pin(body.pin, staff.pin_salt, staff.pin_hash):
        raise HTTPException(status_code=401, detail="Unknown outlet or staff member")
    return schemas.StaffLoginOut(
        token=issue_staff_token(staff),
        staff_name=staff.name,
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        slug=restaurant.slug,
    )


@router.get("/staff/orders", response_model=list[schemas.OrderOut])
def staff_list_orders(
    staff: models.Staff = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    """The kitchen board: the outlet's active orders, newest first."""
    orders = (
        db.query(models.Order)
        .filter(
            models.Order.restaurant_id == staff.restaurant_id,
            models.Order.status.in_(("placed", "preparing", "ready")),
        )
        .order_by(desc(models.Order.created_at), desc(models.Order.number))
        .limit(100)
        .all()
    )
    return [_order_out(db, o) for o in orders]


@router.patch("/staff/orders/{order_id}", response_model=schemas.OrderOut)
def staff_advance_order(
    order_id: str,
    body: schemas.StaffOrderStatusUpdate,
    staff: models.Staff = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    """Advance one order one step forward: placed → preparing → ready.
    Serving, cancelling and payment verification stay with the owner."""
    try:
        oid = uuid.UUID(order_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Order not found")
    order = (
        db.query(models.Order)
        .filter(
            models.Order.id == oid,
            models.Order.restaurant_id == staff.restaurant_id,
        )
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    allowed = {"placed": "preparing", "preparing": "ready"}
    if allowed.get(order.status) != body.status:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move an order from {order.status} to {body.status}",
        )
    order.status = body.status
    db.commit()
    db.refresh(order)
    return _order_out(db, order)
