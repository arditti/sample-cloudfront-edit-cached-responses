import json
import os

import httpx
from flask import Flask, Response, render_template, request

app = Flask(__name__)
client = httpx.Client(timeout=20)  # Shared by all threads, so that connections are reused.


def original(name):
    """The original, from the CloudFront cache."""
    origin = os.environ.get("ORIGIN") or f"https://{request.headers['x-base-host']}"
    response = client.get(f"{origin}/original/{name}")
    response.raise_for_status()
    return response.content.decode()


# For one visitor: never cached.
@app.get("/flask/me/home.html")
def home():
    greeting = render_template("greeting.html", visitor=request.headers["x-visitor"], framework="Flask")
    page = original("home.html").replace("<!--slot-->", greeting, 1)
    return Response(page, mimetype="text/html", headers={"cache-control": "private, no-store"})


# For a group: CloudFront keeps one copy for each.
@app.get("/flask/app.js")
def script():
    country, language, bucket = request.headers["x-group"].split("-")
    line = f"globalThis.__visitor={json.dumps({'country': country, 'language': language, 'bucket': bucket})};\n"
    return Response(line + original("app.js"), mimetype="text/javascript", headers={"cache-control": "public, max-age=3600"})
