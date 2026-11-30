import csv
import io
import os
import re
from decimal import Decimal
from django.db.models import Sum, Max, Min, Count
from django.http import HttpResponse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from PIL import Image as PILImage, ImageOps
import requests
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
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


def _load_reportlab_image(image_field, max_w: float, max_h: float):
    """Safely loads a local or remote Cloudinary image into a properly proportioned ReportLab Image."""
    if not image_field:
        return None
    raw_bytes = None
    try:
        if hasattr(image_field, "path") and image_field.path and os.path.exists(image_field.path):
            with open(image_field.path, "rb") as f:
                raw_bytes = f.read()
    except Exception:
        raw_bytes = None

    if raw_bytes is None:
        try:
            url = image_field.url
            if url and (url.startswith("http://") or url.startswith("https://")):
                resp = requests.get(url, timeout=8)
                if resp.status_code == 200 and resp.content:
                    raw_bytes = resp.content
        except Exception:
            raw_bytes = None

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

        orig_w, orig_h = img.size
        if orig_w <= 0 or orig_h <= 0:
            return None

        ratio = min(max_w / float(orig_w), max_h / float(orig_h))
        draw_w = max(24.0, orig_w * ratio)
        draw_h = max(24.0, orig_h * ratio)

        out = io.BytesIO()
        img.save(out, format="JPEG", quality=92)
        out.seek(0)
        return RLImage(out, width=draw_w, height=draw_h)
    except Exception:
        return None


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
                "player_code": p.player_code,
                "full_name": p.full_name,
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


def export_report_excel(tournament):
    report = build_auction_report_data(tournament)
    wb = openpyxl.Workbook()

    header_fill = PatternFill(start_color="0F294A", end_color="0F294A", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)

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
        cell.alignment = Alignment(horizontal="center")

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

    # Sheet 2: Sold Players
    ws2 = wb.create_sheet("Sold Players")
    s_headers = ["Team", "Player Code", "Player Name", "Role", "Category", "Base Price", "Sold Price"]
    ws2.append(s_headers)
    for cell in ws2[1]:
        cell.fill = header_fill
        cell.font = header_font
    for t in report["team_reports"]:
        for p in t["players"]:
            ws2.append([
                t["team_name"],
                p["player_code"],
                p["full_name"],
                p["role_display"],
                p["category"],
                p["base_price"],
                p["sold_price"],
            ])

    # Sheet 3: Unsold Players
    ws3 = wb.create_sheet("Unsold Players")
    u_headers = ["Player Code", "Player Name", "Role", "Base Price"]
    ws3.append(u_headers)
    for cell in ws3[1]:
        cell.fill = header_fill
        cell.font = header_font
    for p in report["unsold_players"]:
        ws3.append([p["player_code"], p["full_name"], p["role"], p["base_price"]])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    response = HttpResponse(
        buf.read(),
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


def export_report_pdf(tournament):
    report = build_auction_report_data(tournament)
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
        elements.append(Spacer(1, 10))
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
        p_rows = [["#", "Lot / Code", "Player Name", "Role", "Category", "Base Price", "Sold Price"]]
        for idx, p in enumerate(t["players"], start=1):
            p_rows.append([
                str(idx),
                p["player_code"],
                p["full_name"],
                p["role_display"],
                p["category"] or "-",
                _pdf_money(p["base_price"], sym),
                _pdf_money(p["sold_price"], sym),
            ])
        ptable = Table(p_rows, repeatRows=1, colWidths=[30, 82, 200, 115, 100, 100, 101])
        ptable.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("ALIGN", (5, 0), (-1, -1), "RIGHT"),
                    ("PADDING", (0, 0), (-1, -1), 4.5),
                ]
            )
        )
        elements.append(ptable)

    if report["unsold_players"]:
        elements.append(Spacer(1, 16))
        elements.append(Paragraph(f"<b>3. Unsold Players ({len(report['unsold_players'])})</b>", styles["Heading2"]))
        elements.append(Spacer(1, 6))
        u_rows = [["#", "Lot / Code", "Player Name", "Role", "Base Price"]]
        for idx, p in enumerate(report["unsold_players"], start=1):
            u_rows.append([
                str(idx),
                p["player_code"],
                p["full_name"],
                p["role"],
                _pdf_money(p["base_price"], sym),
            ])
        utable = Table(u_rows, repeatRows=1, colWidths=[34, 96, 260, 180, 158])
        utable.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#9f1239")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fff1f2")]),
                    ("ALIGN", (4, 0), (4, -1), "RIGHT"),
                    ("PADDING", (0, 0), (-1, -1), 4.5),
                ]
            )
        )
        elements.append(utable)

    doc.build(elements)
    buf.seek(0)
    response = HttpResponse(buf.read(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-auction-results.pdf"'
    return response


def export_registered_players_pdf(tournament, include_contact: bool = False):
    """Exports all registered tournament players and their details into a clean landscape PDF."""
    players = list(
        tournament.players.select_related("category", "sold_to_team").order_by("id")
    )
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        rightMargin=20,
        leftMargin=20,
        topMargin=22,
        bottomMargin=22,
    )
    styles = getSampleStyleSheet()
    cell_style = styles["BodyText"]
    cell_style.fontSize = 8
    cell_style.leading = 10

    elements = []
    sym = tournament.currency_symbol

    total = len(players)
    approved = sum(1 for p in players if p.registration_status == "APPROVED")
    pending = sum(1 for p in players if p.registration_status == "PENDING")
    sold = sum(1 for p in players if p.auction_status == "SOLD")
    unsold = sum(1 for p in players if p.auction_status == "UNSOLD")

    elements.append(
        Paragraph(
            f"<b>{_xml_escape(tournament.name)} ({_xml_escape(tournament.season)}) — Registered Players Directory</b>",
            styles["Title"],
        )
    )
    elements.append(
        Paragraph(
            f"Total Registered: <b>{total}</b> | Approved: <b>{approved}</b> | "
            f"Pending: <b>{pending}</b> | Sold: <b>{sold}</b> | Unsold: <b>{unsold}</b>",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    if include_contact:
        headers = [
            "#",
            "Code",
            "Player Name",
            "Role",
            "Category",
            "Base Price",
            "Age",
            "City",
            "Bat / Bowl",
            "Stats (M/R/W)",
            "Phone",
            "Reg.",
            "Auction Status",
        ]
        col_widths = [22, 54, 108, 66, 54, 62, 26, 58, 102, 56, 62, 48, 72]
    else:
        headers = [
            "#",
            "Code",
            "Player Name",
            "Role",
            "Category",
            "Base Price",
            "Age",
            "City",
            "Bat / Bowl",
            "Stats (M/R/W)",
            "Reg.",
            "Auction Status",
        ]
        col_widths = [24, 58, 124, 72, 60, 68, 28, 66, 114, 62, 50, 74]

    rows = [headers]
    for idx, p in enumerate(players, start=1):
        cat_label = p.get_category_tier_display() if hasattr(p, "get_category_tier_display") else (p.category.name if p.category else "Silver")
        bat_short = (p.get_batting_style_display() or "-").replace("-Hand Bat", "H")
        bowl_short = p.get_bowling_style_display() or "-"
        bat_bowl = f"{bat_short} / {bowl_short}"
        stats_str = f"{p.matches}M / {p.runs}R / {p.wickets}W" if (p.matches or p.runs or p.wickets) else "-"
        if p.auction_status == "SOLD" and p.sold_to_team:
            auc_str = f"SOLD ({p.sold_to_team.short_name})"
        else:
            auc_str = p.get_auction_status_display() if hasattr(p, "get_auction_status_display") else p.auction_status

        row = [
            str(idx),
            _format_serial(p.player_code, p.id),
            Paragraph(f"<b>{_xml_escape(p.full_name)}</b>", cell_style),
            Paragraph(_xml_escape(p.get_role_display()), cell_style),
            Paragraph(_xml_escape(cat_label), cell_style),
            _pdf_money(p.base_price, sym),
            str(p.age or "-"),
            Paragraph(_xml_escape(p.city or "-"), cell_style),
            Paragraph(_xml_escape(bat_bowl), cell_style),
            stats_str,
        ]
        if include_contact:
            row.append(p.phone or "-")
        row.extend([p.registration_status, Paragraph(_xml_escape(auc_str), cell_style)])
        rows.append(row)

    if len(rows) == 1:
        elements.append(Paragraph("No players registered in this tournament yet.", styles["Normal"]))
    else:
        ptable = Table(rows, repeatRows=1, colWidths=col_widths)
        ptable.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f294a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("ALIGN", (5, 0), (6, -1), "RIGHT"),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(ptable)

    doc.build(elements)
    buf.seek(0)
    response = HttpResponse(buf.read(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-registered-players.pdf"'
    return response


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

    p_rows = [["#", "Serial", "Player Name", "Role", "Category", "Bat / Bowl", "Acquired", "Base Price", "Purchase Price"]]
    for idx, p in enumerate(squad, start=1):
        cat_label = p.get_category_tier_display() if p.category_tier else (p.category.name if p.category else "Silver")
        bat = (p.get_batting_style_display() or "-").replace("-Hand Bat", "H")
        bowl = p.get_bowling_style_display() or "-"
        acq = "Pre-Purchased" if getattr(p, "is_pre_purchased", False) else "Live Auction"
        p_rows.append(
            [
                str(idx),
                _format_serial(p.player_code, p.id),
                Paragraph(f"<b>{_xml_escape(p.full_name)}</b>", cell_style),
                Paragraph(_xml_escape(p.get_role_display()), cell_style),
                Paragraph(_xml_escape(cat_label), cell_style),
                Paragraph(_xml_escape(f"{bat} / {bowl}"), cell_style),
                acq,
                _pdf_money(p.base_price, sym),
                _pdf_money(p.sold_price or 0, sym),
            ]
        )

    ptable = Table(p_rows, repeatRows=1, colWidths=[24, 46, 134, 78, 72, 128, 78, 82, 86])
    ptable.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
                ("FONTNAME", (0, 1), (-1, -1), "Times-Roman"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (7, 0), (8, -1), "RIGHT"),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    elements.append(ptable)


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


def export_all_teams_pdf(tournament):
    """Exports all registered teams organized cleanly team-wise with budgets and complete player rosters."""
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
    response = HttpResponse(buf.read(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{tournament.slug}-all-teams.pdf"'
    return response
