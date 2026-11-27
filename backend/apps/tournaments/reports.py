import csv
import io
from decimal import Decimal
from django.db.models import Sum, Max, Min, Count
from django.http import HttpResponse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer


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
                        "player_code": p.player_code,
                        "full_name": p.full_name,
                        "role": p.role,
                        "role_display": p.get_role_display(),
                        "category": p.category.name if p.category else "",
                        "base_price": float(p.base_price),
                        "sold_price": float(p.sold_price or 0),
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
            p.player_code or "-",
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
