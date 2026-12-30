"""Which painting of the entry fits right now: the season, the light, and what falls from the sky."""

import logging
from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal, cast

import httpx

type Season = Literal["spring", "summer", "autumn", "winter", "snow"]
type Light = Literal["sun", "grey", "wet", "night"]
type Falling = Literal["nothing", "rain", "snow"]

# Rain takes the snow away, so there is no wet snow.
SCENES = [
    f"{season}-{light}"
    for season in ("spring", "summer", "autumn", "winter", "snow")
    for light in ("sun", "grey", "wet", "night")
    if (season, light) != ("snow", "wet")
]
FORECAST = "https://api.open-meteo.com/v1/forecast"  # free, and needs no account
ASK = {
    "current": "temperature_2m,weather_code,is_day,snow_depth",
    "daily": "sunrise,sunset",
    "timezone": "auto",
    "forecast_days": "1",
}
# When a birch changes in the south of Sweden: buds, full leaves, yellow, bare.
TURNS: list[tuple[tuple[int, int], Season]] = [
    ((3, 20), "spring"),
    ((5, 6), "summer"),
    ((9, 21), "autumn"),
    ((11, 11), "winter"),
]
log = logging.getLogger("door")


@dataclass(frozen=True)
class Scene:
    painting: str
    falling: Falling
    weather: str


def season(day: date) -> Season:
    now: Season = "winter"
    for (month, first), name in TURNS:
        if (day.month, day.day) >= (month, first):
            now = name
    return now


def sky(code: int) -> tuple[str, Light, Falling]:
    """The world weather code as a word, a light and what falls. https://open-meteo.com/en/docs"""
    if code <= 1:
        return "Clear", "sun", "nothing"
    if code == 2:
        return "Some cloud", "sun", "nothing"
    if code == 3:
        return "Overcast", "grey", "nothing"
    if code <= 48:
        return "Fog", "grey", "nothing"
    if 71 <= code <= 77 or 85 <= code <= 86:
        return "Snow", "grey", "snow"
    if code >= 95:
        return "Thunder", "wet", "rain"
    return "Rain", "wet", "rain"


def scene(day: date, code: int, is_day: bool, snow_cm: float, degrees: float, sun: str) -> Scene:
    word, light, falling = sky(code)
    ground = "snow" if snow_cm >= 1 else season(day)
    if not is_day:
        light = "night"
    elif ground == "snow" and light == "wet":
        light = "grey"
    return Scene(f"{ground}-{light}", falling, f"{round(degrees)}° · {word} · {sun}")


def guess(now: datetime) -> Scene:
    """Until the forecast answers."""
    return Scene(f"{season(now.date())}-{'grey' if 8 <= now.hour < 17 else 'night'}", "nothing", "")


async def look_outside(latitude: float, longitude: float) -> Scene:
    ask = {**ASK, "latitude": str(latitude), "longitude": str(longitude)}
    async with httpx.AsyncClient(timeout=10) as http:
        answer = (await http.get(FORECAST, params=ask)).raise_for_status().json()
    now, today = cast(dict[str, float], answer["current"]), cast(dict[str, list[str]], answer["daily"])
    here = datetime.fromisoformat(cast(str, answer["current"]["time"]))
    is_day = now["is_day"] == 1
    sunrise, sunset = (datetime.fromisoformat(today[which][0]) for which in ("sunrise", "sunset"))
    if is_day:
        sun = f"Dark {sunset:%H:%M}"
    else:
        sun = f"Light {sunrise:%H:%M}" if here < sunrise else f"Dark since {sunset:%H:%M}"
    code, snow_cm = int(now["weather_code"]), (now["snow_depth"] or 0) * 100
    return scene(here.date(), code, is_day, snow_cm, now["temperature_2m"], sun)
