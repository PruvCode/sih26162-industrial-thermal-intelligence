from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.inference import classify_event

router = APIRouter(prefix="/api", tags=["classification"])


class EventInput(BaseModel):
    lat: float = Field(..., description="Latitude of the thermal event")
    lon: float = Field(..., description="Longitude of the thermal event")
    frp: float = Field(..., description="Fire Radiative Power (MW) from FIRMS")
    bright_t31: float = Field(..., description="Brightness temperature (K) from FIRMS")
    confidence_score: float = Field(..., ge=0, le=1, description="FIRMS detection confidence, 0-1")
    dist_to_industrial_m: float
    dist_to_power_m: float
    dist_to_mining_m: float
    dist_to_cropland_m: float
    dist_to_forest_m: float
    persistence_count_30d: int
    hour_of_day: int = Field(..., ge=0, le=23)
    month: int = Field(..., ge=1, le=12)
    is_daynight: int = Field(..., ge=0, le=1)


@router.post("/classify")
def classify(event: EventInput):
    return classify_event(**event.model_dump())
