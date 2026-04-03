from fastapi import APIRouter, Depends, BackgroundTasks, HTTPException
from models.user import User
from routers.auth import get_current_user
from services.tor_client import check_tor_connected, renew_circuit
from pydantic import BaseModel
import structlog

log = structlog.get_logger()
router = APIRouter(prefix="/tor", tags=["tor"])

# Name of the TOR container as seen by Docker
_TOR_CONTAINER = "webreviewer-tor-1"


def _docker_client():
    import docker
    return docker.from_env()


def _get_tor_container():
    try:
        return _docker_client().containers.get(_TOR_CONTAINER)
    except Exception:
        return None


class TorStatus(BaseModel):
    connected: bool
    exit_ip: str | None
    container_running: bool = True


@router.get("/status", response_model=TorStatus)
async def tor_status(user: User = Depends(get_current_user)):
    """Check whether TOR is reachable and return the current exit node IP."""
    c = _get_tor_container()
    container_running = c is not None and c.status == "running"
    if not container_running:
        return TorStatus(connected=False, exit_ip=None, container_running=False)
    result = await check_tor_connected()
    return TorStatus(**result, container_running=True)


@router.post("/stop", response_model=dict)
async def stop_tor(user: User = Depends(get_current_user)):
    """Stop the TOR container."""
    c = _get_tor_container()
    if c is None:
        raise HTTPException(status_code=404, detail="TOR container not found")
    if c.status != "running":
        return {"message": "TOR container is already stopped"}
    try:
        c.stop(timeout=10)
        log.info("tor_container_stopped")
        return {"message": "TOR container stopped"}
    except Exception as exc:
        log.error("tor_stop_failed", error=str(exc))
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/start", response_model=dict)
async def start_tor(user: User = Depends(get_current_user)):
    """Start (or restart) the TOR container."""
    c = _get_tor_container()
    if c is None:
        raise HTTPException(status_code=404, detail="TOR container not found")
    try:
        if c.status == "running":
            return {"message": "TOR container is already running"}
        c.start()
        log.info("tor_container_started")
        return {"message": "TOR container started"}
    except Exception as exc:
        log.error("tor_start_failed", error=str(exc))
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/renew", response_model=dict)
async def renew_tor_circuit(
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
):
    """Request a new TOR circuit (rotates the exit IP)."""
    background_tasks.add_task(renew_circuit)
    return {"message": "Circuit renewal requested"}
