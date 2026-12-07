"""Database setup for MenuQR.

The connection string comes from the environment only:

    DATABASE_URL=postgresql+psycopg2://postgres:<password>@<host>:6543/postgres

Use the Transaction pooler (port 6543, user postgres.<project-ref>) from the
Supabase dashboard (Project Settings -> Database -> Connection string). The
direct host is IPv6-only and Render's free tier cannot reach IPv6.

When DATABASE_URL is not set, the app falls back to a local SQLite file so
the API can be run and explored without any cloud account.
"""
import os
from datetime import timezone as dt_timezone

from sqlalchemy import DateTime, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.types import TypeDecorator


class UTCDateTime(TypeDecorator):
    """Timezone-aware datetime that round-trips correctly on SQLite.

    Postgres stores timestamptz natively. SQLite has no timezone support:
    datetimes come back naive, which breaks every comparison with aware
    datetimes. On SQLite we therefore store naive UTC and re-attach UTC on
    read. On Postgres the values pass through untouched.
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if dialect.name == "sqlite" and value.tzinfo is not None:
            return value.astimezone(dt_timezone.utc).replace(tzinfo=None)
        return value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if dialect.name == "sqlite" and value.tzinfo is None:
            return value.replace(tzinfo=dt_timezone.utc)
        return value


DATABASE_URL = os.environ.get("DATABASE_URL") or "sqlite:///./menuqr.db"

connect_args = {}
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
