import json
import os
from pathlib import Path

import httpx
from django.conf import settings
from django.core.wsgi import get_wsgi_application
from django.http import HttpResponse
from django.template.loader import render_to_string
from django.urls import path

settings.configure(
    # Only CloudFront can call this function, and it sends the host name of the function.
    ALLOWED_HOSTS=["*"],
    ROOT_URLCONF=__name__,
    TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates", "DIRS": [Path(__file__).parent / "templates"]}],
)

client = httpx.Client(timeout=20)  # Shared by all threads, so that connections are reused.


def original(request, name):
    """The original, from the CloudFront cache."""
    origin = os.environ.get("ORIGIN") or f"https://{request.headers['x-base-host']}"
    response = client.get(f"{origin}/original/{name}")
    response.raise_for_status()
    return response.content.decode()


# For one visitor: never cached.
def home(request):
    greeting = render_to_string("greeting.html", {"visitor": request.headers["x-visitor"], "framework": "Django"})
    page = original(request, "home.html").replace("<!--slot-->", greeting, 1)
    return HttpResponse(page, headers={"cache-control": "private, no-store"})


# For a group: CloudFront keeps one copy for each.
def script(request):
    country, language, bucket = request.headers["x-group"].split("-")
    line = f"globalThis.__visitor={json.dumps({'country': country, 'language': language, 'bucket': bucket})};\n"
    return HttpResponse(line + original(request, "app.js"), content_type="text/javascript", headers={"cache-control": "public, max-age=3600"})


urlpatterns = [path("django/me/home.html", home), path("django/app.js", script)]
app = get_wsgi_application()
