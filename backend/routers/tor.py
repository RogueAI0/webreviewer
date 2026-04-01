from fastapi import APIRouter, Depends, BackgroundTasks
from models.user import User
from routers.auth import get_current_user
from services.tor_client import check_tor_connected, renew_circuit
from pydantic import BaseModel

router = APIRouter(prefix="/tor", tags=["tor"])


class TorStatus(BaseModel):
    connected: bool
    exit_ip: str | None


@router.get("/status", response_model=TorStatus)
async def tor_status(user: User = Depends(get_current_user)):
    """Check whether TOR is reachable and return the current exit node IP."""
    return await check_tor_connected()


@router.post("/renew", response_model=dict)
async def renew_tor_circuit(
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
):
    """Request a new TOR circuit (rotates the exit IP)."""
    background_tasks.add_task(renew_circuit)
    return {"message": "Circuit renewal requested"}
