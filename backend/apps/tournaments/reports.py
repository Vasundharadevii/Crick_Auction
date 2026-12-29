import csv
import io
import os
import re
import threading
import zipfile
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from functools import wraps
from decimal import Decimal
from django.db.models import Sum, Max, Min, Count
from django.http import HttpResponse
import openpyxl
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Font, PatternFill, Alignment
from PIL import Image as PILImage, ImageOps
import requests
from reportlab import rl_config
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import ImageReader
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Table,
    TableStyle,
    Paragraph,
    Spacer,
    Image as RLImage,
    PageBreak,
)


def _format_serial(code, fallback_id=1) -> str:
    text = str(code or "").strip()
    m = re.search(r"(\d+)$", text)
    if m:
        return f"{int(m.group(1)):03d}"
    return f"{max(1, int(fallback_id or 1)):03d}"


def _load_image_bytes(image_field):
    """Loads raw image bytes safely from bundled demo_assets, local disk, Django storage, or remote Cloudinary/HTTP URL."""
    if not image_field:
        return None
    raw_bytes = None
    try:
        field_name = str(getattr(image_field, "name", "") or "").replace("\\", "/").lstrip("/")
        if field_name.startswith("demo/"):
            from pathlib import Path
            demo_subpath = field_name[len("demo/"):]
            bundled = Path(__file__).resolve().parent.parent / "auction" / "demo_assets" / demo_subpath
            if bundled.exists() and bundled.is_file():
                return bundled.read_bytes()
    except Exception:
        pass
    try:
        if hasattr(image_field, "path") and image_field.path and os.path.exists(image_field.path):
            with open(image_field.path, "rb") as f:
                raw_bytes = f.read()
    except Exception:
        raw_bytes = None

    if raw_bytes is None:
        try:
            with image_field.open("rb") as f:
                raw_bytes = f.read()
        except Exception:
            raw_bytes = None

    if raw_bytes is None:
        try:
            url = image_field.url
            if url and (url.startswith("http://") or url.startswith("https://")):
                resp = requests.get(url, timeout=10)
                if resp.status_code == 200 and resp.content:
                    raw_bytes = resp.content
        except Exception:
            raw_bytes = None

    return raw_bytes


# Embed photos as raw bytes; the default text encoding of binary data is slower and 25% larger.
rl_config.useA85 = 0

# Exports run on a very small server. Cloudinary shrinks the photos for us, several at a time, instead of
# this server downloading and resizing every full-size original. Only one export is built at once.
SMALL_PX = 560
LARGE_PX = 1000
_CACHE_MAX = 400
_small_cache = OrderedDict()
_cache_lock = threading.Lock()
_export_lock = threading.Lock()
# Shared so connections are reused; opening a new one per photo costs more CPU than the whole PDF.
_http = requests.Session()
_http.mount("https://", requests.adapters.HTTPAdapter(pool_connections=2, pool_maxsize=8))


def _one_export_at_a_time(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        with _export_lock:
            return fn(*args, **kwargs)

    return wrapper


def _cloudinary_resized_url(image_field, px: int):
    try:
        url = image_field.url if image_field else ""
    except Exception:
        return None
    if "res.cloudinary.com/" not in url or "/image/upload/" not in url or "/demo/" in url:
        return None
    return url.replace(
        "/image/upload/", f"/image/upload/c_limit,w_{px},h_{px},q_auto:good,b_white,f_jpg/", 1
    )


def _fetch_resized(image_field, px: int):
    """Returns small JPEG bytes from Cloudinary, or None when the photo is not hosted there."""
    url = _cloudinary_resized_url(image_field, px)
    if not url:
        return None
    if px == SMALL_PX:
        with _cache_lock:
            if url in _small_cache:
                _small_cache.move_to_end(url)
                return _small_cache[url]
    try:
        resp = _http.get(url, timeout=10)
        data = resp.content if resp.status_code == 200 else None
    except requests.RequestException:
        data = None
    if data and px == SMALL_PX:
        with _cache_lock:
            _small_cache[url] = data
            while len(_small_cache) > _CACHE_MAX:
                _small_cache.popitem(last=False)
    return data


def _prefetch_photos(image_fields):
    fields = [f for f in image_fields if f]
    if fields:
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(lambda f: _fetch_resized(f, SMALL_PX), fields))


class _JpegReader(ImageReader):
    """
    ReportLab unpacks every photo to raw pixels only to compute a unique name, and keeps them all in
    memory until the PDF is finished (300MB for 150 players). JPEG bytes identify the photo just as well.
    """

    def __init__(self, data: bytes):
        super().__init__(io.BytesIO(data))
        self._jpeg_bytes = data
        self._dataA = None  # JPEGs have no transparency

    def getRGBData(self):
        return self._jpeg_bytes


def _ready_jpeg(image_field, px: int):
    """Returns (jpeg_bytes, width, height) that can be embedded as is, without decoding the pixels."""
    data = _fetch_resized(image_field, px)
    if not data:
        return None
    try:
        with PILImage.open(io.BytesIO(data)) as img:  # reads only the header
            if img.format == "JPEG" and img.mode == "RGB" and img.getexif().get(0x0112, 1) == 1:
                return data, img.size[0], img.size[1]
    except Exception:
        pass
    return None


def _load_pil_rgb_image(image_field, px: int = LARGE_PX):
    raw_bytes = _fetch_resized(image_field, px) or _load_image_bytes(image_field)
    if not raw_bytes:
        return None
    try:
        img = PILImage.open(io.BytesIO(raw_bytes))
        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGB")
        if img.mode == "RGBA":
            bg = PILImage.new("RGB", img.size, (255, 255, 255))
            bg.paste(img, mask=img.split()[3])
            img = bg
        if img.size[0] <= 0 or img.size[1] <= 0:
            return None
        return img
    except Exception:
        return None


def _load_reportlab_image(image_field, max_w: float, max_h: float):
    """Safely loads a local or remote Cloudinary image into a properly proportioned ReportLab Image."""
    px = SMALL_PX if max(max_w, max_h) * 3 <= SMALL_PX else LARGE_PX
    ready = _ready_jpeg(image_field, px)
    if ready:
        data, orig_w, orig_h = ready
        ratio = min(max_w / float(orig_w), max_h / float(orig_h))
        flowable = RLImage(
            io.BytesIO(data), width=max(20.0, orig_w * ratio), height=max(20.0, orig_h * ratio)
        )
        flowable._img = _JpegReader(data)
        return flowable
    img = _load_pil_rgb_image(image_field, px)
    if img is None:
        return None
    try:
        orig_w, orig_h = img.size
        ratio = min(max_w / float(orig_w), max_h / float(orig_h))
        draw_w = max(20.0, orig_w * ratio)
        draw_h = max(20.0, orig_h * ratio)

        # Downscale huge source photos cleanly for crisp, fast PDF generation
        target_px_w = max(180, int(draw_w * 3))
        target_px_h = max(180, int(draw_h * 3))
        if orig_w > target_px_w or orig_h > target_px_h:
            img.thumbnail((target_px_w, target_px_h), PILImage.Resampling.LANCZOS)

        out = io.BytesIO()
        img.save(out, format="JPEG", quality=92)
        out.seek(0)
        return RLImage(out, width=draw_w, height=draw_h)
    except Exception:
        return None


def _load_openpyxl_image(image_field, max_w_px: int = 104, max_h_px: int = 126):
    """Loads a resized, aspect-ratio-preserving openpyxl Image for embedding inside Excel cells."""
    ready = _ready_jpeg(image_field, SMALL_PX)
    if ready:
        data, orig_w, orig_h = ready
        ratio = min(max_w_px / float(orig_w), max_h_px / float(orig_h))
        xl_img = XLImage(io.BytesIO(data))
        xl_img.width = max(24, int(round(orig_w * ratio)))
        xl_img.height = max(24, int(round(orig_h * ratio)))
        return xl_img
    img = _load_pil_rgb_image(image_field, SMALL_PX)
    if img is None:
        return None
    try:
        orig_w, orig_h = img.size
        ratio = min(max_w_px / float(orig_w), max_h_px / float(orig_h))
        draw_w = max(24, int(round(orig_w * ratio)))
        draw_h = max(24, int(round(orig_h * ratio)))
        resized = img.resize((draw_w, draw_h), PILImage.Resampling.LANCZOS)
        out = io.BytesIO()
        resized.save(out, format="PNG")
        out.seek(0)
        xl_img = XLImage(out)
        xl_img.width = draw_w
        xl_img.height = draw_h
        return xl_img
    except Exception:
        return None


def _pdf_photo_cell(image_field, fallback_text: str, max_w: float, max_h: float, cell_style):
    rl_img = _load_reportlab_image(image_field, max_w=max_w, max_h=max_h)
    if rl_img is not None:
        return rl_img
    return Paragraph(
        f"<font size='16' color='#1e3a8a'><b>{_xml_escape(fallback_text)}</b></font>",
        ParagraphStyle("PhotoFallback", parent=cell_style, alignment=1),
    )


def _build_player_card_grid_tables(
    players,
    sym: str,
    styles,
    include_contact: bool = False,
    show_sold_price_primary: bool = False,
    card_width: float = 196.0,
    gap: float = 6.0,
    cols: int = 4,
    photo_row_h: float = 94.0,
):
    """
    Renders players in a compact, print-friendly multi-column card grid matching the website PlayerCard layout.
    Supports configurable column count (e.g. 5 cols x 2 rows = 10 cards/page on Landscape A4) and photo height.
    """
    hdr_left = ParagraphStyle(
        "CardHdrL",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=9.5,
        textColor=colors.HexColor("#fde68a"),
    )
    hdr_right = ParagraphStyle(
        "CardHdrR",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=7,
        leading=9,
        alignment=2,
        textColor=colors.white,
    )
    name_style = ParagraphStyle(
        "CardName",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=10.5,
        textColor=colors.HexColor("#0f2147"),
    )
    meta_style = ParagraphStyle(
        "CardMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=7.4,
        leading=9.2,
        textColor=colors.HexColor("#475569"),
    )
    price_style = ParagraphStyle(
        "CardPrice",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=9.8,
        textColor=colors.HexColor("#1e3a8a"),
    )
    status_style = ParagraphStyle(
        "CardStatus",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=7.4,
        leading=9,
        alignment=1,
    )

    def _make_single_card(p):
        serial = _format_serial(p.player_code, p.id)
        tier_raw = (getattr(p, "category_tier", None) or "SILVER").upper()
        tier_short = "STAR" if tier_raw == "STAR" else "GOLD" if tier_raw == "GOLD" else "SILVER"
        photo_cell = _pdf_photo_cell(
            p.photo,
            (p.full_name or serial)[0].upper(),
            max_w=card_width - 14,
            max_h=photo_row_h - 8,
            cell_style=meta_style,
        )

        bat_short = (p.get_batting_style_display() or "").replace("-Hand Bat", "H Bat")
        role_line = p.get_role_display() + (f" • {bat_short}" if bat_short else "")

        info_bits = []
        if p.age:
            info_bits.append(f"Age {p.age}")
        if p.city:
            info_bits.append(p.city)
        if include_contact and p.phone:
            info_bits.append(p.phone)
        sub_meta = " • ".join(info_bits) if info_bits else "-"

        if show_sold_price_primary and p.sold_price is not None:
            price_line = f"Price: {_pdf_money(p.sold_price, sym)}  (Base {_pdf_money(p.base_price, sym)})"
        else:
            price_line = f"Base: {_pdf_money(p.base_price, sym)}"

        if p.auction_status == "SOLD" and p.sold_to_team:
            tag = "PRE-PURCHASED" if getattr(p, "is_pre_purchased", False) else "SOLD"
            status_text = f"{tag} • {p.sold_to_team.short_name}"
            if not show_sold_price_primary and p.sold_price is not None:
                status_text += f" ({_pdf_money(p.sold_price, sym)})"
            status_bg = colors.HexColor("#dcfce7") if tag == "SOLD" else colors.HexColor("#fef3c7")
            status_fg = "#166534" if tag == "SOLD" else "#92400e"
        elif p.auction_status == "UNSOLD":
            status_text = "UNSOLD"
            status_bg = colors.HexColor("#ffe4e6")
            status_fg = "#9f1239"
        elif p.registration_status != "APPROVED":
            status_text = f"REG: {p.registration_status}"
            status_bg = colors.HexColor("#fef3c7")
            status_fg = "#92400e"
        else:
            status_text = "AVAILABLE"
            status_bg = colors.HexColor("#e0e7ff")
            status_fg = "#1e3a8a"

        top_bar = Table(
            [[Paragraph(f"#{_xml_escape(serial)}", hdr_left), Paragraph(tier_short, hdr_right)]],
            colWidths=[card_width * 0.5, card_width * 0.5],
        )
        top_bar.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#0f294a")),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )

        details_block = [
            Paragraph(_xml_escape((p.full_name or "")[:30]), name_style),
            Paragraph(_xml_escape(role_line[:38]), meta_style),
            Paragraph(_xml_escape(price_line), price_style),
            Paragraph(_xml_escape(sub_meta[:42]), meta_style),
        ]

        card = Table(
            [
                [top_bar],
                [photo_cell],
                [details_block],
                [Paragraph(f"<font color='{status_fg}'>{_xml_escape(status_text)}</font>", status_style)],
            ],
            colWidths=[card_width],
            rowHeights=[16, photo_row_h, 48, 16],
        )
        card.setStyle(
            TableStyle(
                [
                    ("BOX", (0, 0), (-1, -1), 1.0, colors.HexColor("#7aa7e8")),
                    ("BACKGROUND", (0, 1), (0, 1), colors.white),
                    ("ALIGN", (0, 1), (0, 1), "CENTER"),
                    ("VALIGN", (0, 1), (0, 1), "MIDDLE"),
                    ("LINEBELOW", (0, 1), (0, 1), 0.75, colors.HexColor("#9ec0f0")),
                    ("BACKGROUND", (0, 2), (0, 2), colors.HexColor("#dbeafe")),
                    ("VALIGN", (0, 2), (0, 2), "TOP"),
                    ("LEFTPADDING", (0, 2), (0, 2), 6),
                    ("RIGHTPADDING", (0, 2), (0, 2), 6),
                    ("TOPPADDING", (0, 2), (0, 2), 3),
                    ("BOTTOMPADDING", (0, 2), (0, 2), 2),
                    ("BACKGROUND", (0, 3), (0, 3), status_bg),
                    ("LINEABOVE", (0, 3), (0, 3), 0.5, colors.HexColor("#9ec0f0")),
                    ("VALIGN", (0, 3), (0, 3), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (0, 0), 0),
                    ("BOTTOMPADDING", (0, 0), (0, 0), 0),
                    ("LEFTPADDING", (0, 0), (0, 0), 0),
                    ("RIGHTPADDING", (0, 0), (0, 0), 0),
                    ("TOPPADDING", (0, 1), (0, 1), 3),
                    ("BOTTOMPADDING", (0, 1), (0, 1), 3),
                    ("TOPPADDING", (0, 3), (0, 3), 2),
                    ("BOTTOMPADDING", (0, 3), (0, 3), 2),
                ]
            )
        )
        return card

    _prefetch_photos(p.photo for p in players)
    grid_rows = []
    for i in range(0, len(players), cols):
        chunk = players[i : i + cols]
        row_cells = []
        for c_idx in range(cols):
            if c_idx > 0:
                row_cells.append("")
            if c_idx < len(chunk):
                row_cells.append(_make_single_card(chunk[c_idx]))
            else:
                row_cells.append("")
        grid_rows.append(row_cells)

    col_widths = []
    for c_idx in range(cols):
        if c_idx > 0:
            col_widths.append(gap)
        col_widths.append(card_width)
    outer = Table(grid_rows, colWidths=col_widths)
    outer.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return outer


def build_auction_report_data(tournament):
    """Builds complete team-wise, role-wise, and overall auction summary data."""
    settings_obj = tournament.settings
    approved_teams = tournament.teams.filter(registration_status="APPROVED").order_by("name")
    all_players = tournament.players.filter(registration_status="APPROVED")
    sold_players = all_players.filter(auction_status="SOLD").select_related("sold_to_team", "category")
    unsold_players = all_players.filter(auction_status="UNSOLD").select_related("category")

    highest_sale = sold_players.order_by("-sold_price").first()
    lowest_sale = sold_players.order_by("sold_price").first()
    total_expenditure = sold_players.aggregate(total=Sum("sold_price"))["total"] or Decimal("0")

    highest_bid_obj = None
    if hasattr(tournament, "auction_session"):
        highest_bid_obj = (
            tournament.auction_session.bids.filter(is_undone=False)
            .select_related("player", "team")
            .order_by("-amount")
            .first()
        )

    team_reports = []
    for team in approved_teams:
        squad = list(
            team.purchased_players.filter(auction_status="SOLD")
            .select_related("category")
            .order_by("-sold_price")
        )
        team_reports.append(
            {
                "team_id": team.id,
                "team_name": team.name,
                "short_name": team.short_name,
                "logo": team.logo.url if team.logo else None,
                "owner_name": team.owner_name,
                "total_purse": float(team.total_purse),
                "total_spent": float(team.amount_spent),
                "remaining_purse": float(team.remaining_purse),
                "squad_size_target": settings_obj.squad_size,
                "min_squad_size": settings_obj.min_squad_size,
                "max_squad_size": settings_obj.max_squad_size,
                "players_purchased": team.players_purchased,
                "remaining_slots": max(0, settings_obj.squad_size - team.players_purchased),
                "players": [
                    {
                        "id": p.id,
                        "player_code": _format_serial(p.player_code, p.id),
                        "full_name": p.full_name,
                        "photo": p.photo.url if p.photo else None,
                        "role": p.role,
                        "role_display": p.get_role_display(),
                        "category": p.get_category_tier_display() if p.category_tier else (p.category.name if p.category else "Silver Player"),
                        "base_price": float(p.base_price),
                        "sold_price": float(p.sold_price or 0),
                        "is_pre_purchased": bool(getattr(p, "is_pre_purchased", False)),
                    }
                    for p in squad
                ],
            }
        )

    role_summary = list(
        sold_players.values("role")
        .annotate(
            count=Count("id"),
            total_spent=Sum("sold_price"),
            highest_price=Max("sold_price"),
            lowest_price=Min("sold_price"),
        )
        .order_by("-total_spent")
    )
    for r in role_summary:
        r["total_spent"] = float(r["total_spent"] or 0)
        r["highest_price"] = float(r["highest_price"] or 0)
        r["lowest_price"] = float(r["lowest_price"] or 0)

    return {
        "tournament": {
            "id": tournament.id,
            "name": tournament.name,
            "season": tournament.season,
            "currency": tournament.currency,
            "currency_symbol": tournament.currency_symbol,
            "status": tournament.status,
        },
        "summary": {
            "total_players": all_players.count(),
            "players_sold": sold_players.count(),
            "players_unsold": unsold_players.count(),
            "players_upcoming": all_players.filter(auction_status="UPCOMING").count(),
            "total_expenditure": float(total_expenditure),
            "highest_bid": (
                {
                    "amount": float(highest_bid_obj.amount),
                    "player_name": highest_bid_obj.player.full_name,
                    "team_name": highest_bid_obj.team.name,
                }
                if highest_bid_obj
                else None
            ),
            "highest_purchase": (
                {
                    "player_name": highest_sale.full_name,
                    "role": highest_sale.get_role_display(),
                    "team_name": highest_sale.sold_to_team.name if highest_sale.sold_to_team else "",
                    "price": float(highest_sale.sold_price or 0),
                }
                if highest_sale
                else None
            ),
            "lowest_purchase": (
                {
                    "player_name": lowest_sale.full_name,
                    "role": lowest_sale.get_role_display(),
                    "team_name": lowest_sale.sold_to_team.name if lowest_sale.sold_to_team else "",
                    "price": float(lowest_sale.sold_price or 0),
                }
                if lowest_sale
                else None
            ),
        },
        "team_reports": team_reports,
        "role_summary": role_summary,
        "unsold_players": [
            {
                "id": p.id,
                "player_code": _format_serial(p.player_code, p.id),
                "full_name": p.full_name,
                "photo": p.photo.url if p.photo else None,
                "role": p.get_role_display(),
                "base_price": float(p.base_price),
            }
            for p in unsold_players
        ],
    }


def export_report_csv(tournament):
    report = build_auction_report_data(tournament)
    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-auction-report.csv"'
    writer = csv.writer(response)

    writer.writerow([f"{tournament.name} ({tournament.season}) - Auction Report"])
    writer.writerow([])
    writer.writerow(["Team", "Player Code", "Player Name", "Role", "Category", "Base Price", "Sold Price"])
    for team in report["team_reports"]:
        if not team["players"]:
            writer.writerow([team["team_name"], "-", "No players purchased", "-", "-", 0, 0])
        for p in team["players"]:
            writer.writerow([
                team["team_name"],
                p["player_code"],
                p["full_name"],
                p["role_display"],
                p["category"],
                p["base_price"],
                p["sold_price"],
            ])

    writer.writerow([])
    writer.writerow(["Team Summary"])
    writer.writerow(["Team", "Total Purse", "Spent", "Remaining", "Players Bought", "Remaining Slots"])
    for team in report["team_reports"]:
        writer.writerow([
            team["team_name"],
            team["total_purse"],
            team["total_spent"],
            team["remaining_purse"],
            team["players_purchased"],
            team["remaining_slots"],
        ])
    return response


def _build_report_excel_bytes(tournament) -> bytes:
    report = build_auction_report_data(tournament)
    player_map = {
        p.id: p
        for p in tournament.players.select_related("category", "sold_to_team").order_by("id")
    }
    _prefetch_photos(p.photo for p in player_map.values())
    wb = openpyxl.Workbook()

    header_fill = PatternFill(start_color="0F294A", end_color="0F294A", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    center_align = Alignment(horizontal="center", vertical="center")
    mid_align = Alignment(vertical="center")

    # Sheet 1: Summary & Teams
    ws1 = wb.active
    ws1.title = "Team Summary"
    ws1.append([f"{tournament.name} ({tournament.season}) — Auction Summary"])
    ws1["A1"].font = Font(size=14, bold=True)
    ws1.append([])
    headers = ["Team Name", "Owner", "Total Purse", "Total Spent", "Remaining Purse", "Players Bought", "Remaining Slots"]
    ws1.append(headers)
    for cell in ws1[3]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = center_align

    for t in report["team_reports"]:
        ws1.append([
            t["team_name"],
            t["owner_name"],
            t["total_purse"],
            t["total_spent"],
            t["remaining_purse"],
            t["players_purchased"],
            t["remaining_slots"],
        ])
    for col_letter, width in [("A", 28), ("B", 20), ("C", 16), ("D", 16), ("E", 18), ("F", 16), ("G", 16)]:
        ws1.column_dimensions[col_letter].width = width

    # Sheet 2: Sold Players (with embedded player photos)
    ws2 = wb.create_sheet("Sold Players")
    s_headers = ["Photo", "Team", "Serial", "Player Name", "Role", "Category", "Base Price", "Sold Price"]
    ws2.append(s_headers)
    for cell in ws2[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = center_align
    for col_letter, width in [("A", 19), ("B", 26), ("C", 10), ("D", 24), ("E", 18), ("F", 16), ("G", 14), ("H", 14)]:
        ws2.column_dimensions[col_letter].width = width

    row_idx = 2
    for t in report["team_reports"]:
        for p in t["players"]:
            ws2.append([
                "",
                t["team_name"],
                p["player_code"],
                p["full_name"],
                p["role_display"],
                p["category"],
                p["base_price"],
                p["sold_price"],
            ])
            ws2.row_dimensions[row_idx].height = 102
            for cell in ws2[row_idx]:
                cell.alignment = mid_align
            p_obj = player_map.get(p["id"])
            xl_img = _load_openpyxl_image(p_obj.photo if p_obj else None, max_w_px=104, max_h_px=126)
            if xl_img is not None:
                ws2.add_image(xl_img, f"A{row_idx}")
            else:
                ws2[f"A{row_idx}"].value = p["player_code"]
                ws2[f"A{row_idx}"].alignment = center_align
            row_idx += 1

    # Sheet 3: Unsold Players (with embedded player photos)
    ws3 = wb.create_sheet("Unsold Players")
    u_headers = ["Photo", "Serial", "Player Name", "Role", "Base Price"]
    ws3.append(u_headers)
    for cell in ws3[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = center_align
    for col_letter, width in [("A", 19), ("B", 10), ("C", 26), ("D", 20), ("E", 16)]:
        ws3.column_dimensions[col_letter].width = width

    u_row = 2
    for p in report["unsold_players"]:
        ws3.append(["", p["player_code"], p["full_name"], p["role"], p["base_price"]])
        ws3.row_dimensions[u_row].height = 102
        for cell in ws3[u_row]:
            cell.alignment = mid_align
        p_obj = player_map.get(p["id"])
        xl_img = _load_openpyxl_image(p_obj.photo if p_obj else None, max_w_px=104, max_h_px=126)
        if xl_img is not None:
            ws3.add_image(xl_img, f"A{u_row}")
        else:
            ws3[f"A{u_row}"].value = p["player_code"]
            ws3[f"A{u_row}"].alignment = center_align
        u_row += 1

    # Sheet 4: All Registered Players (with embedded player photos)
    ws4 = wb.create_sheet("All Players")
    a_headers = ["Photo", "Serial", "Player Name", "Role", "Category", "Age", "City", "Base Price", "Status", "Team", "Sold Price"]
    ws4.append(a_headers)
    for cell in ws4[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = center_align
    for col_letter, width in [("A", 19), ("B", 10), ("C", 24), ("D", 18), ("E", 16), ("F", 8), ("G", 16), ("H", 14), ("I", 14), ("J", 24), ("K", 14)]:
        ws4.column_dimensions[col_letter].width = width

    a_row = 2
    for p_obj in player_map.values():
        serial = _format_serial(p_obj.player_code, p_obj.id)
        cat_label = p_obj.get_category_tier_display() if p_obj.category_tier else (p_obj.category.name if p_obj.category else "Silver")
        ws4.append([
            "",
            serial,
            p_obj.full_name,
            p_obj.get_role_display(),
            cat_label,
            p_obj.age or "",
            p_obj.city or "",
            float(p_obj.base_price or 0),
            "PRE-PURCHASED" if getattr(p_obj, "is_pre_purchased", False) else p_obj.auction_status,
            p_obj.sold_to_team.name if p_obj.sold_to_team else "",
            float(p_obj.sold_price or 0) if p_obj.sold_price is not None else "",
        ])
        ws4.row_dimensions[a_row].height = 102
        for cell in ws4[a_row]:
            cell.alignment = mid_align
        xl_img = _load_openpyxl_image(p_obj.photo, max_w_px=104, max_h_px=126)
        if xl_img is not None:
            ws4.add_image(xl_img, f"A{a_row}")
        else:
            ws4[f"A{a_row}"].value = serial
            ws4[f"A{a_row}"].alignment = center_align
        a_row += 1

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()


@_one_export_at_a_time
def export_report_excel(tournament):
    excel_bytes = _build_report_excel_bytes(tournament)
    response = HttpResponse(
        excel_bytes,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-auction-report.xlsx"'
    return response


def _pdf_currency_prefix(symbol: str) -> str:
    """ReportLab's built-in Helvetica font does not contain the Unicode Rupee glyph (₹)."""
    if not symbol or symbol.strip() == "₹":
        return "Rs. "
    return symbol


def _format_indian_number(amount) -> str:
    val = int(round(float(amount or 0)))
    sign = "-" if val < 0 else ""
    s = str(abs(val))
    if len(s) <= 3:
        return f"{sign}{s}"
    last3 = s[-3:]
    rest = s[:-3]
    parts = []
    while len(rest) > 2:
        parts.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        parts.append(rest)
    parts.reverse()
    return f"{sign}{','.join(parts)},{last3}"


def _pdf_money(amount, symbol: str = "₹") -> str:
    prefix = _pdf_currency_prefix(symbol)
    formatted = _format_indian_number(amount) if prefix == "Rs. " else f"{int(round(float(amount or 0))):,}"
    return f"{prefix}{formatted}"


def _xml_escape(text) -> str:
    return (
        str(text or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


@_one_export_at_a_time
def export_report_pdf(tournament):
    report = build_auction_report_data(tournament)
    player_obj_map = {
        p.id: p for p in tournament.players.select_related("category", "sold_to_team")
    }
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        rightMargin=24,
        leftMargin=24,
        topMargin=24,
        bottomMargin=24,
    )
    styles = getSampleStyleSheet()
    cell_style = ParagraphStyle("ReportCell", parent=styles["Normal"], fontSize=9, leading=11)
    elements = []
    sym = tournament.currency_symbol

    elements.append(
        Paragraph(
            f"<b>{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — Official Auction Results Report</b>",
            styles["Title"],
        )
    )
    summary = report["summary"]
    highest_str = ""
    if summary.get("highest_purchase"):
        hp = summary["highest_purchase"]
        highest_str = (
            f" | Highest Buy: <b>{_xml_escape(hp['player_name'])}</b> "
            f"({_xml_escape(hp['team_name'])}, {_pdf_money(hp['price'], sym)})"
        )
    elements.append(
        Paragraph(
            f"Total Approved Players: <b>{summary['total_players']}</b> | "
            f"Sold: <b>{summary['players_sold']}</b> | "
            f"Unsold: <b>{summary['players_unsold']}</b> | "
            f"Total Expenditure: <b>{_pdf_money(summary['total_expenditure'], sym)}</b>{highest_str}",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 14))

    elements.append(Paragraph("<b>1. Team Financial & Squad Summary</b>", styles["Heading2"]))
    elements.append(Spacer(1, 6))
    team_rows = [["Team", "Code", "Owner", "Total Purse", "Total Spent", "Remaining Purse", "Bought", "Open Slots"]]
    for t in report["team_reports"]:
        team_rows.append([
            t["team_name"],
            t["short_name"],
            t["owner_name"] or "-",
            _pdf_money(t["total_purse"], sym),
            _pdf_money(t["total_spent"], sym),
            _pdf_money(t["remaining_purse"], sym),
            str(t["players_purchased"]),
            str(t["remaining_slots"]),
        ])

    table = Table(team_rows, repeatRows=1, colWidths=[165, 52, 115, 92, 92, 98, 52, 62])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f294a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("ALIGN", (3, 0), (-1, -1), "RIGHT"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(table)
    elements.append(Spacer(1, 16))

    elements.append(Paragraph("<b>2. Team-by-Team Purchased Players & Prices</b>", styles["Heading2"]))
    for t in report["team_reports"]:
        elements.append(Spacer(1, 8))
        elements.append(
            Paragraph(
                f"<b>{_xml_escape(t['team_name'])} ({_xml_escape(t['short_name'])})</b> — "
                f"Players Bought: {t['players_purchased']} | "
                f"Spent: {_pdf_money(t['total_spent'], sym)} | "
                f"Remaining: {_pdf_money(t['remaining_purse'], sym)}",
                styles["Heading3"],
            )
        )
        if not t["players"]:
            elements.append(Paragraph("No players purchased yet.", styles["Normal"]))
            continue
        team_player_objs = [player_obj_map[p["id"]] for p in t["players"] if p["id"] in player_obj_map]
        elements.append(
            _build_player_card_grid_tables(
                team_player_objs,
                sym=sym,
                styles=styles,
                include_contact=False,
                show_sold_price_primary=True,
                card_width=190.0,
                gap=6.0,
            )
        )

    if report["unsold_players"]:
        elements.append(Spacer(1, 12))
        elements.append(Paragraph(f"<b>3. Unsold Players ({len(report['unsold_players'])})</b>", styles["Heading2"]))
        elements.append(Spacer(1, 6))
        unsold_objs = [player_obj_map[p["id"]] for p in report["unsold_players"] if p["id"] in player_obj_map]
        elements.append(
            _build_player_card_grid_tables(
                unsold_objs,
                sym=sym,
                styles=styles,
                include_contact=False,
                show_sold_price_primary=False,
                card_width=190.0,
                gap=6.0,
            )
        )

    doc.build(elements)
    buf.seek(0)
    response = HttpResponse(buf.read(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-auction-results.pdf"'
    return response


def _build_registered_players_pdf_bytes(tournament, include_contact: bool = False) -> bytes:
    """
    Builds a crisp landscape A4 player-card directory PDF with EXACTLY 10 players per page
    (5 columns x 2 rows) on Page 1 and every middle page; only the final page may have fewer
    than 10 if fewer players remain.
    """
    players = list(
        tournament.players.select_related("category", "sold_to_team").order_by("id")
    )
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        rightMargin=14,
        leftMargin=14,
        topMargin=12,
        bottomMargin=12,
    )
    styles = getSampleStyleSheet()
    compact_title = ParagraphStyle(
        "RegGridTitle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12.5,
        leading=14,
        textColor=colors.HexColor("#0f2147"),
        spaceAfter=1,
    )
    compact_sub = ParagraphStyle(
        "RegGridSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=9.5,
        textColor=colors.HexColor("#334155"),
        spaceAfter=5,
    )

    elements = []
    sym = tournament.currency_symbol

    total = len(players)
    approved = sum(1 for p in players if p.registration_status == "APPROVED")
    pending = sum(1 for p in players if p.registration_status == "PENDING")
    sold = sum(1 for p in players if p.auction_status == "SOLD")
    unsold = sum(1 for p in players if p.auction_status == "UNSOLD")

    if not players:
        elements.append(
            Paragraph(
                f"<b>{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — Registered Players Directory</b>",
                compact_title,
            )
        )
        elements.append(Paragraph("No players registered in this tournament yet.", styles["Normal"]))
    else:
        # Strict 10-players-per-page chunking (5 cols x 2 rows) on every page including Page 1
        per_page = 10
        total_pages = (total + per_page - 1) // per_page
        for page_idx, start in enumerate(range(0, total, per_page), start=1):
            if page_idx > 1:
                elements.append(PageBreak())
            page_slice = players[start : start + per_page]
            if page_idx == 1:
                elements.append(
                    Paragraph(
                        f"<b>{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — Registered Players Directory</b>",
                        compact_title,
                    )
                )
                elements.append(
                    Paragraph(
                        f"Total Registered: <b>{total}</b> | Approved: <b>{approved}</b> | "
                        f"Pending: <b>{pending}</b> | Sold: <b>{sold}</b> | Unsold: <b>{unsold}</b> "
                        f"| Page <b>{page_idx} / {total_pages}</b>",
                        compact_sub,
                    )
                )
            else:
                elements.append(
                    Paragraph(
                        f"<b>{_xml_escape(tournament.name)}</b> — Registered Players Directory "
                        f"(Page <b>{page_idx} / {total_pages}</b> • Players {start + 1}–{start + len(page_slice)} of {total})",
                        compact_sub,
                    )
                )
            elements.append(
                _build_player_card_grid_tables(
                    page_slice,
                    sym=sym,
                    styles=styles,
                    include_contact=include_contact,
                    show_sold_price_primary=False,
                    card_width=157.0,
                    gap=6.0,
                    cols=5,
                    photo_row_h=156.0,
                )
            )

    doc.build(elements)
    buf.seek(0)
    return buf.read()


@_one_export_at_a_time
def export_registered_players_pdf(tournament, include_contact: bool = False):
    """Exports all registered tournament players and their photos into a clean landscape PDF."""
    pdf_bytes = _build_registered_players_pdf_bytes(tournament, include_contact=include_contact)
    response = HttpResponse(pdf_bytes, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-registered-players.pdf"'
    return response


@_one_export_at_a_time
def export_single_player_pdf(player, include_contact: bool = False):
    """Exports an individual player's complete profile PDF with a large, crisp, properly proportioned photo."""
    tournament = player.tournament
    sym = tournament.currency_symbol
    serial = _format_serial(player.player_code, player.id)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        rightMargin=34,
        leftMargin=34,
        topMargin=32,
        bottomMargin=32,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "PlayerDossierTitle",
        parent=styles["Title"],
        fontName="Times-Bold",
        fontSize=22,
        leading=26,
        textColor=colors.HexColor("#0f2147"),
        alignment=0,
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "PlayerDossierSub",
        parent=styles["Normal"],
        fontName="Times-Roman",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    section_style = ParagraphStyle(
        "PlayerSection",
        parent=styles["Heading2"],
        fontName="Times-Bold",
        fontSize=13,
        leading=17,
        textColor=colors.HexColor("#0f2147"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "PlayerBody",
        parent=styles["Normal"],
        fontName="Times-Roman",
        fontSize=10.5,
        leading=15,
        textColor=colors.HexColor("#0f172a"),
    )

    elements = []
    elements.append(
        Paragraph(
            f"{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — Official Player Profile",
            subtitle_style,
        )
    )

    # Large, clear, properly proportioned player portrait (up to 215 x 265 pt)
    rl_photo = _load_reportlab_image(player.photo, max_w=215, max_h=265)
    if rl_photo is not None:
        photo_cell = rl_photo
    else:
        photo_cell = Paragraph(
            f"<b><font size='28' color='#1e3a8a'>{_xml_escape(serial)}</font></b><br/><br/>"
            "<font size='9' color='#64748b'>No Photo Uploaded</font>",
            ParagraphStyle("NoPhoto", parent=body_style, alignment=1),
        )

    cat_label = (
        player.get_category_tier_display()
        if hasattr(player, "get_category_tier_display") and player.category_tier
        else (player.category.name if player.category else "Silver Player")
    )
    if player.auction_status == "SOLD" and player.sold_to_team:
        if getattr(player, "is_pre_purchased", False):
            status_text = f"Pre-Purchased by {player.sold_to_team.name} ({_pdf_money(player.sold_price, sym)})"
        else:
            status_text = f"Sold to {player.sold_to_team.name} ({_pdf_money(player.sold_price, sym)})"
    else:
        status_text = player.get_auction_status_display()

    summary_lines = [
        Paragraph(f"<b>Player #{_xml_escape(serial)}</b>", subtitle_style),
        Paragraph(f"<b>{_xml_escape(player.full_name)}</b>", title_style),
        Spacer(1, 6),
        Paragraph(f"<b>Playing Role:</b> {_xml_escape(player.get_role_display())}", body_style),
        Paragraph(f"<b>Category:</b> {_xml_escape(cat_label)}", body_style),
        Paragraph(f"<b>Base Price:</b> {_pdf_money(player.base_price, sym)}", body_style),
        Paragraph(f"<b>Auction Status:</b> {_xml_escape(status_text)}", body_style),
        Paragraph(f"<b>Registration Status:</b> {_xml_escape(player.get_registration_status_display())}", body_style),
    ]
    if player.is_overseas:
        summary_lines.append(Paragraph("<b>Player Type:</b> Overseas Player", body_style))

    hero_table = Table([[photo_cell, summary_lines]], colWidths=[230, 297])
    hero_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (0, 0), (0, 0), "CENTER"),
                ("BOX", (0, 0), (0, 0), 1.5, colors.HexColor("#d4a017")),
                ("BACKGROUND", (0, 0), (0, 0), colors.HexColor("#f8fafc")),
                ("BACKGROUND", (1, 0), (1, 0), colors.HexColor("#fffdf8")),
                ("BOX", (1, 0), (1, 0), 0.75, colors.HexColor("#d9cfbd")),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (-1, -1), 12),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    elements.append(hero_table)
    elements.append(Spacer(1, 14))

    # Section 1: Personal & Cricketing Profile
    elements.append(Paragraph("1. Personal & Cricketing Details", section_style))
    detail_rows = [
        ["Player Serial Number", serial, "Age", f"{player.age} Years" if player.age else "-"],
        ["Batting Hand", player.get_batting_style_display() or "-", "Bowling Style", player.get_bowling_style_display() or "-"],
        ["City / Location", player.city or "-", "Experience", f"{player.experience_years} Years" if player.experience_years else "-"],
        ["Date of Birth", str(player.date_of_birth) if player.date_of_birth else "-", "Overseas", "Yes" if player.is_overseas else "No"],
    ]
    if include_contact:
        detail_rows.append(["Phone", player.phone or "-", "Email", player.email or "-"])

    dt = Table(detail_rows, colWidths=[125, 138, 115, 149])
    dt.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Times-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Times-Bold"),
                ("FONTNAME", (1, 0), (1, -1), "Times-Roman"),
                ("FONTNAME", (3, 0), (3, -1), "Times-Roman"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#f1f5f9")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    elements.append(dt)
    elements.append(Spacer(1, 12))

    # Section 2: Career Statistics
    elements.append(Paragraph("2. Career Statistics", section_style))
    stats_rows = [
        ["Matches", "Runs", "Wickets", "Batting Avg", "Strike Rate", "Economy", "Highest / Best"],
        [
            str(player.matches or 0),
            str(player.runs or 0),
            str(player.wickets or 0),
            f"{float(player.batting_avg or 0):.2f}",
            f"{float(player.strike_rate or 0):.2f}",
            f"{float(player.economy_rate or 0):.2f}",
            f"{player.highest_score or '-'} / {player.best_bowling or '-'}",
        ],
    ]
    st = Table(stats_rows, colWidths=[62, 62, 62, 76, 76, 68, 121])
    st.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f2147")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
                ("FONTNAME", (0, 1), (-1, -1), "Times-Roman"),
                ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(st)

    if player.additional_stats:
        elements.append(Spacer(1, 10))
        elements.append(Paragraph("3. Additional Notes & Highlights", section_style))
        elements.append(Paragraph(_xml_escape(player.additional_stats), body_style))

    doc.build(elements)
    buf.seek(0)
    safe_name = re.sub(r"[^a-z0-9]+", "-", (player.full_name or "player").lower()).strip("-") or "player"
    response = HttpResponse(buf.read(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="player-{serial}-{safe_name}.pdf"'
    return response


def _append_team_pdf_section(elements, team, styles, sym: str):
    """Appends one complete team dossier block (logo, budget summary, and full player roster)."""
    section_title = ParagraphStyle(
        "TeamTitle",
        parent=styles["Heading2"],
        fontName="Times-Bold",
        fontSize=15,
        leading=19,
        textColor=colors.HexColor("#0f2147"),
        spaceAfter=4,
    )
    meta_style = ParagraphStyle(
        "TeamMeta",
        parent=styles["Normal"],
        fontName="Times-Roman",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#334155"),
    )
    cell_style = ParagraphStyle(
        "TeamCell",
        parent=styles["Normal"],
        fontName="Times-Roman",
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#0f172a"),
    )

    logo_img = _load_reportlab_image(team.logo, max_w=64, max_h=64)
    header_info = [
        Paragraph(f"<b>{_xml_escape(team.name)} ({_xml_escape(team.short_name)})</b>", section_title),
        Paragraph(
            f"Owner: <b>{_xml_escape(team.owner_name or '-')}</b> | "
            f"Captain: <b>{_xml_escape(team.captain_name or '-')}</b> | "
            f"City: <b>{_xml_escape(team.city or '-')}</b>",
            meta_style,
        ),
    ]
    if logo_img is not None:
        hdr_table = Table([[logo_img, header_info]], colWidths=[76, 652])
        hdr_table.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(hdr_table)
    else:
        for item in header_info:
            elements.append(item)

    elements.append(Spacer(1, 8))

    settings_obj = getattr(team.tournament, "settings", None)
    squad_target = settings_obj.squad_size if settings_obj else 15
    remaining_slots = max(0, squad_target - team.players_purchased)

    budget_rows = [
        ["Total Budget", "Spent Amount", "Remaining Balance", "Players Owned", "Remaining Slots"],
        [
            _pdf_money(team.total_purse, sym),
            _pdf_money(team.amount_spent, sym),
            _pdf_money(team.remaining_purse, sym),
            f"{team.players_purchased} / {squad_target}",
            str(remaining_slots),
        ],
    ]
    btable = Table(budget_rows, colWidths=[150, 150, 160, 134, 134])
    btable.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f2147")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
                ("FONTNAME", (0, 1), (-1, -1), "Times-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#fdf8ec")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(btable)
    elements.append(Spacer(1, 10))

    squad = list(
        team.purchased_players.filter(auction_status="SOLD")
        .select_related("category")
        .order_by("-is_pre_purchased", "-sold_price", "id")
    )
    if not squad:
        elements.append(Paragraph("No players assigned or purchased yet.", meta_style))
        return

    elements.append(
        _build_player_card_grid_tables(
            squad,
            sym=sym,
            styles=styles,
            include_contact=False,
            show_sold_price_primary=True,
            card_width=190.0,
            gap=6.0,
        )
    )


@_one_export_at_a_time
def export_single_team_pdf(team):
    """Exports an individual team's complete budget & squad details to PDF."""
    tournament = team.tournament
    sym = tournament.currency_symbol
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        rightMargin=28,
        leftMargin=28,
        topMargin=26,
        bottomMargin=26,
    )
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(
            f"<b>{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — Team Squad Report</b>",
            styles["Title"],
        ),
        Spacer(1, 8),
    ]
    _append_team_pdf_section(elements, team, styles, sym)
    doc.build(elements)
    buf.seek(0)
    safe_team = re.sub(r"[^a-z0-9]+", "-", (team.name or "team").lower()).strip("-") or "team"
    response = HttpResponse(buf.read(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{safe_team}-squad.pdf"'
    return response


def _build_all_teams_pdf_bytes(tournament) -> bytes:
    """Builds the landscape PDF bytes for all approved teams organized team-wise WITH embedded player photos."""
    sym = tournament.currency_symbol
    teams = list(
        tournament.teams.filter(registration_status="APPROVED")
        .select_related("tournament", "tournament__settings")
        .order_by("name")
    )
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        rightMargin=26,
        leftMargin=26,
        topMargin=24,
        bottomMargin=24,
    )
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(
            f"<b>{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — All Teams & Squads Directory</b>",
            styles["Title"],
        ),
        Paragraph(f"Total Registered Approved Teams: <b>{len(teams)}</b>", styles["Normal"]),
        Spacer(1, 12),
    ]

    if not teams:
        elements.append(Paragraph("No approved teams registered in this tournament yet.", styles["Normal"]))
    else:
        for idx, team in enumerate(teams):
            if idx > 0:
                elements.append(PageBreak())
            _append_team_pdf_section(elements, team, styles, sym)

    doc.build(elements)
    buf.seek(0)
    return buf.read()


@_one_export_at_a_time
def export_all_teams_pdf(tournament):
    """Exports all registered teams organized cleanly team-wise with budgets, rosters, and player photos."""
    pdf_bytes = _build_all_teams_pdf_bytes(tournament)
    response = HttpResponse(pdf_bytes, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-all-teams.pdf"'
    return response


@_one_export_at_a_time
def export_tournament_zip(tournament, include_contact: bool = False):
    """
    Exports a complete ZIP bundle containing:
    - registered_players.csv (with local relative paths to photos/ — zero broken links)
    - team_squads.csv (with team budgets, squads, prices, and local photo paths)
    - registered_players.pdf (with embedded player photos)
    - all_teams_squads.pdf (with embedded player photos & team logos)
    - auction_report.xlsx (with embedded player photos)
    - photos/<serial>-<name>.jpg (actual player image files)
    """
    players = list(
        tournament.players.select_related("category", "sold_to_team").order_by("id")
    )
    teams = list(
        tournament.teams.filter(registration_status="APPROVED")
        .select_related("tournament", "tournament__settings")
        .order_by("name")
    )

    zip_buf = io.BytesIO()
    photo_rel_map = {}

    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        # 1. Add actual player photo files into photos/ folder
        for p in players:
            serial = _format_serial(p.player_code, p.id)
            pil_img = _load_pil_rgb_image(p.photo)
            if pil_img is not None:
                safe_name = re.sub(r"[^a-z0-9]+", "-", (p.full_name or "player").lower()).strip("-") or "player"
                rel_path = f"photos/{serial}-{safe_name}.jpg"
                img_out = io.BytesIO()
                pil_img.save(img_out, format="JPEG", quality=92)
                zf.writestr(rel_path, img_out.getvalue())
                photo_rel_map[p.id] = rel_path
            else:
                photo_rel_map[p.id] = ""

        # 2. Add registered_players.csv with exact local photo file paths
        p_csv = io.StringIO()
        p_writer = csv.writer(p_csv)
        p_headers = [
            "Serial",
            "Player Name",
            "Role",
            "Category",
            "Age",
            "City",
            "Batting Style",
            "Bowling Style",
            "Base Price",
            "Registration Status",
            "Auction Status",
            "Team",
            "Sold Price",
            "Photo File",
        ]
        if include_contact:
            p_headers.extend(["Phone", "Email"])
        p_writer.writerow(p_headers)
        for p in players:
            serial = _format_serial(p.player_code, p.id)
            cat_label = p.get_category_tier_display() if p.category_tier else (p.category.name if p.category else "Silver")
            status_val = "PRE-PURCHASED" if getattr(p, "is_pre_purchased", False) else p.auction_status
            row = [
                serial,
                p.full_name,
                p.get_role_display(),
                cat_label,
                p.age or "",
                p.city or "",
                p.get_batting_style_display() or "",
                p.get_bowling_style_display() or "",
                float(p.base_price or 0),
                p.registration_status,
                status_val,
                p.sold_to_team.name if p.sold_to_team else "",
                float(p.sold_price or 0) if p.sold_price is not None else "",
                photo_rel_map.get(p.id, ""),
            ]
            if include_contact:
                row.extend([p.phone or "", p.email or ""])
            p_writer.writerow(row)
        zf.writestr("registered_players.csv", p_csv.getvalue())

        # 3. Add team_squads.csv with budgets and local photo paths
        t_csv = io.StringIO()
        t_writer = csv.writer(t_csv)
        t_writer.writerow([
            "Team Name",
            "Short Name",
            "Total Purse",
            "Spent",
            "Remaining Purse",
            "Player Serial",
            "Player Name",
            "Role",
            "Acquisition",
            "Purchase Price",
            "Photo File",
        ])
        for team in teams:
            squad = list(
                team.purchased_players.filter(auction_status="SOLD")
                .select_related("category")
                .order_by("-is_pre_purchased", "-sold_price", "id")
            )
            if not squad:
                t_writer.writerow([
                    team.name,
                    team.short_name,
                    float(team.total_purse),
                    float(team.amount_spent),
                    float(team.remaining_purse),
                    "-",
                    "No players purchased",
                    "-",
                    "-",
                    0,
                    "",
                ])
            else:
                for p in squad:
                    serial = _format_serial(p.player_code, p.id)
                    acq = "Pre-Purchased" if getattr(p, "is_pre_purchased", False) else "Live Auction"
                    t_writer.writerow([
                        team.name,
                        team.short_name,
                        float(team.total_purse),
                        float(team.amount_spent),
                        float(team.remaining_purse),
                        serial,
                        p.full_name,
                        p.get_role_display(),
                        acq,
                        float(p.sold_price or 0),
                        photo_rel_map.get(p.id, ""),
                    ])
        zf.writestr("team_squads.csv", t_csv.getvalue())

        # 4. Include photo-rich PDFs & Excel workbook inside the ZIP archive
        zf.writestr(
            f"{tournament.slug}-registered-players.pdf",
            _build_registered_players_pdf_bytes(tournament, include_contact=include_contact),
        )
        zf.writestr(
            f"{tournament.slug}-all-teams.pdf",
            _build_all_teams_pdf_bytes(tournament),
        )
        zf.writestr(
            f"{tournament.slug}-auction-report.xlsx",
            _build_report_excel_bytes(tournament),
        )

    zip_buf.seek(0)
    response = HttpResponse(zip_buf.read(), content_type="application/zip")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-auction-data-with-photos.zip"'
    return response
