"""MenuQR API — FastAPI backend for QR digital menus.

Run locally:
    pip install -r requirements.txt
    cp .env.example .env   # fill in SUPABASE_URL + DATABASE_URL
    uvicorn main:app --reload

Deploy: see render.yaml (Render free tier) and README.md.
"""
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from database import Base, engine  # noqa: E402
import models  # noqa: E402,F401  (registers the tables on Base)
import routes_owner  # noqa: E402
import routes_public  # noqa: E402
import routes_staff  # noqa: E402

app = FastAPI(title="MenuQR API")

# The public menu page calls this API from the browser. CORS_ORIGINS can be
# set to a comma-separated list (e.g. the Vercel frontend domain); the
# default allows any origin, which is fine while developing.
cors_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["*"],
)

app.include_router(routes_public.router, prefix="/api")
app.include_router(routes_owner.router, prefix="/api")
app.include_router(routes_staff.router, prefix="/api")


@app.on_event("startup")
def create_tables():
    # Creates the tables if they do not exist yet. Migrations are out of
    # scope for v1; if the models change, recreate the tables. In production
    # the tables come from schema.sql run in the Supabase SQL editor.
    Base.metadata.create_all(bind=engine)


@app.get("/")
def home():
    return {"message": "MenuQR API running"}


@app.get("/health")
def health():
    return {"status": "ok"}
