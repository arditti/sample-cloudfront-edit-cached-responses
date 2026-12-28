import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.templating import Jinja2Templates


@asynccontextmanager
async def lifespan(app: FastAPI):
    # One client for the life of the app, so that connections are reused.
    async with httpx.AsyncClient(timeout=20) as client:
        app.state.client = client
        yield


app = FastAPI(lifespan=lifespan)
templates = Jinja2Templates(Path(__file__).parent / "templates")


async def original(request: Request, name: str) -> str:
    """The original, from the CloudFront cache."""
    origin = os.environ.get("ORIGIN") or f"https://{request.headers['x-base-host']}"
    response = await request.app.state.client.get(f"{origin}/original/{name}")
    response.raise_for_status()
    return response.content.decode()


# For one visitor: never cached.
@app.get("/fastapi/me/home.html")
async def home(request: Request):
    greeting = templates.get_template("greeting.html").render(visitor=request.headers["x-visitor"], framework="FastAPI")
    page = (await original(request, "home.html")).replace("<!--slot-->", greeting, 1)
    return Response(page, media_type="text/html", headers={"cache-control": "private, no-store"})


# For a group: CloudFront keeps one copy for each.
@app.get("/fastapi/app.js")
async def script(request: Request):
    country, language, bucket = request.headers["x-group"].split("-")
    line = f"globalThis.__visitor={json.dumps({'country': country, 'language': language, 'bucket': bucket})};\n"
    return Response(line + await original(request, "app.js"), media_type="text/javascript", headers={"cache-control": "public, max-age=3600"})
