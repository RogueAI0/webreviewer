"""
Seed script — runs at startup to ensure the admin user exists.
Safe to call repeatedly; does nothing if the user is already present.
"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from models.user import User
from core.security import hash_password
import structlog

log = structlog.get_logger()

ADMIN_EMAIL    = "admin@admin.com"
ADMIN_PASSWORD = "admin"
ADMIN_NAME     = "Admin"


async def seed_admin(db: AsyncSession) -> None:
    result = await db.execute(select(User).where(User.email == ADMIN_EMAIL))
    if result.scalar_one_or_none():
        log.info("seed_admin_exists", email=ADMIN_EMAIL)
        return

    admin = User(
        email=ADMIN_EMAIL,
        hashed_password=hash_password(ADMIN_PASSWORD),
        full_name=ADMIN_NAME,
        is_active=True,
        is_superuser=True,
    )
    db.add(admin)
    await db.commit()
    log.info("seed_admin_created", email=ADMIN_EMAIL)
