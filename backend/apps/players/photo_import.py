"""Downloads a player photo from a public link, refusing anything that is not a public image."""
import io
import ipaddress
import socket
import uuid
from urllib.parse import urlparse

import requests
from django.core.files.base import ContentFile
from PIL import Image

MAX_PHOTO_BYTES = 10 * 1024 * 1024
MAX_PHOTO_PIXELS = 40_000_000
EXTENSIONS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}


class PhotoImportError(Exception):
    pass


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    return ip.is_global and not ip.is_multicast


def _download(url: str) -> bytes:
    try:
        parsed = urlparse(url)
        host, port = parsed.hostname, parsed.port
    except ValueError:
        raise PhotoImportError("Photo link is not valid.")
    if parsed.scheme not in ("http", "https") or not host or port not in (None, 80, 443):
        raise PhotoImportError("Photo link is not valid.")
    try:
        addresses = {info[4][0] for info in socket.getaddrinfo(host, port or 443)}
    except (OSError, UnicodeError):
        raise PhotoImportError("Photo website could not be found.")
    if not addresses or not all(_is_public(a) for a in addresses):
        raise PhotoImportError("Photo link must point to a public website.")
    try:
        with requests.get(
            url,
            stream=True,
            timeout=(10, 20),
            allow_redirects=False,
            headers={"User-Agent": "Mozilla/5.0"},
        ) as resp:
            if resp.status_code != 200:
                raise PhotoImportError(f"Photo link returned status {resp.status_code}.")
            data = bytearray()
            for chunk in resp.iter_content(64 * 1024):
                data.extend(chunk)
                if len(data) > MAX_PHOTO_BYTES:
                    raise PhotoImportError("Photo is larger than 10 MB.")
            return bytes(data)
    except requests.RequestException:
        raise PhotoImportError("Photo could not be downloaded.")


def fetch_photo(url: str) -> ContentFile:
    data = _download(url)
    try:
        with Image.open(io.BytesIO(data)) as image:
            extension = EXTENSIONS.get(image.format)
            if not extension or image.width * image.height > MAX_PHOTO_PIXELS:
                raise PhotoImportError("Photo must be a normal-sized JPG, PNG or WEBP image.")
            image.verify()
    except PhotoImportError:
        raise
    except Exception:
        raise PhotoImportError("Photo link does not contain a valid image.")
    return ContentFile(data, name=f"import-{uuid.uuid4().hex}.{extension}")
