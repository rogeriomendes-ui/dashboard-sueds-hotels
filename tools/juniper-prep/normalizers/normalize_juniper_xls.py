#!/usr/bin/env python3
import argparse
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path


SHEET_NS = "urn:schemas-microsoft-com:office:spreadsheet"
NS = {"s": SHEET_NS}
INDEX_ATTR = f"{{{SHEET_NS}}}Index"


def text_key(value):
    normalized = unicodedata.normalize("NFD", str(value or ""))
    ascii_text = "".join(char for char in normalized if unicodedata.category(char) != "Mn")
    return re.sub(r"[^a-z0-9]+", "", ascii_text.lower())


def parse_date(value, field):
    match = re.match(r"^(\d{2}/\d{2}/\d{4})(?:\s+(\d{1,2}:\d{2}:\d{2}))?", str(value or "").strip())
    if not match:
        raise ValueError(f"{field} ausente ou inválida: {value!r}")
    return datetime.strptime(match.group(1), "%d/%m/%Y").date()


def parse_decimal(value, field):
    raw = str(value or "").strip().replace(" ", "")
    if not raw:
        raise ValueError(f"{field} ausente")
    if "," in raw:
        raw = raw.replace(".", "").replace(",", ".")
    try:
        return Decimal(raw)
    except InvalidOperation as exc:
        raise ValueError(f"{field} inválido: {value!r}") from exc


def parse_int(value, field):
    match = re.match(r"^\s*(\d+)", str(value or ""))
    if not match:
        raise ValueError(f"{field} inválido: {value!r}")
    return int(match.group(1))


def room_count(value):
    match = re.match(r"^\s*(\d+)\s*[xX]\b", str(value or ""))
    return int(match.group(1)) if match else 1


def normalize_hotel(value):
    key = text_key(value)
    if "plaza" in key:
        return "SUEDS PLAZA"
    if "cabr" in key:
        return "SUEDS CABRALIA"
    if "premium" in key:
        return "SUEDS PREMIUM"
    if "segundo" in key or "sol" in key:
        return "SUEDS SEGUNDO SOL"
    if "trancoso" in key:
        return "SUEDS TRANCOSO"
    raise ValueError(f"Hotel Juniper não reconhecido: {value!r}")


def read_rows(path):
    root = ET.parse(path).getroot()
    worksheet = root.find("s:Worksheet", NS)
    if worksheet is None:
        raise ValueError("Planilha SpreadsheetML sem Worksheet")
    rows = []
    for row in worksheet.findall(".//s:Table/s:Row", NS):
        values = []
        column = 1
        for cell in row.findall("s:Cell", NS):
            explicit_index = cell.get(INDEX_ATTR)
            if explicit_index:
                column = int(explicit_index)
            while len(values) < column - 1:
                values.append("")
            data = cell.find("s:Data", NS)
            values.append("" if data is None else (data.text or "").strip())
            column += 1
        rows.append(values)
    return rows


def locate_header(rows):
    required = {"localizador", "fechareserva", "titulardelareserva", "fechaentrada", "fechasalida", "preciocoste", "alojamiento", "adultos"}
    for index, row in enumerate(rows):
        keys = {text_key(value) for value in row}
        if required.issubset(keys):
            return index, row
    raise ValueError("Cabeçalho Juniper não encontrado")


def find_column(headers, predicate, label):
    matches = [index for index, value in enumerate(headers) if predicate(text_key(value))]
    if len(matches) != 1:
        raise ValueError(f"Coluna {label} ausente ou ambígua")
    return matches[0]


def main():
    parser = argparse.ArgumentParser(description="Normaliza o Excel XML da Juniper para a planilha SUEDS")
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--expected-start", required=True, help="DD/MM/AAAA")
    parser.add_argument("--expected-end", required=True, help="DD/MM/AAAA")
    parser.add_argument(
        "--allow-superset-period",
        action="store_true",
        help="Aceita um arquivo com período mais amplo e importa somente as datas esperadas",
    )
    parser.add_argument(
        "--filter-ok-lines",
        action="store_true",
        help="Aceita um arquivo misto e importa somente Estado línea reserva = OK",
    )
    args = parser.parse_args()

    expected_start = datetime.strptime(args.expected_start, "%d/%m/%Y").date()
    expected_end = datetime.strptime(args.expected_end, "%d/%m/%Y").date()
    if expected_end < expected_start:
        raise ValueError("Período esperado inválido")

    rows = read_rows(args.input)
    header_index, headers = locate_header(rows)
    columns = {text_key(value): index for index, value in enumerate(headers)}
    line_status_index = find_column(headers, lambda key: key.startswith("estado") and key.endswith("reserva") and key != "estado", "Estado línea reserva")
    children_index = find_column(headers, lambda key: key.startswith("ni") and len(key) <= 8, "Niños")
    room_index = find_column(headers, lambda key: key.startswith("habitaci"), "Habitación")
    confirmation_index = find_column(headers, lambda key: key.startswith("confirmaci") and key.endswith("estado"), "Confirmación de estado")

    def value(row, key):
        index = columns[key]
        return row[index] if index < len(row) else ""

    groups = defaultdict(list)
    source_rows = 0
    input_rows = 0
    excluded_rows = 0
    excluded_non_ok_rows = 0
    input_dates = []
    for raw_row in rows[header_index + 1:]:
        if not any(str(item).strip() for item in raw_row):
            continue
        input_rows += 1
        sale_date = parse_date(value(raw_row, "fechareserva"), "Fecha Reserva")
        input_dates.append(sale_date)
        if sale_date < expected_start or sale_date > expected_end:
            if args.allow_superset_period:
                excluded_rows += 1
                continue
            raise ValueError(f"Fecha Reserva fora do período esperado: {sale_date:%d/%m/%Y}")
        source_rows += 1
        localizer = value(raw_row, "localizador").strip().upper()
        if not localizer:
            raise ValueError("Linha Juniper sem Localizador")
        hotel = normalize_hotel(value(raw_row, "alojamiento"))
        line_status = raw_row[line_status_index].strip() if line_status_index < len(raw_row) else ""
        if line_status.upper() != "OK":
            if args.filter_ok_lines:
                excluded_non_ok_rows += 1
                source_rows -= 1
                continue
            raise ValueError(f"Estado línea reserva diferente de OK em {localizer}: {line_status!r}")
        currency = value(raw_row, "monedacoste").strip().upper()
        if currency != "BRL":
            raise ValueError(f"Moeda diferente de BRL em {localizer}: {currency!r}")
        groups[(localizer, hotel)].append({
            "sale_date": sale_date,
            "client": value(raw_row, "titulardelareserva").strip(),
            "checkin": parse_date(value(raw_row, "fechaentrada"), "Fecha entrada"),
            "checkout": parse_date(value(raw_row, "fechasalida"), "Fecha salida"),
            "value": parse_decimal(value(raw_row, "preciocoste"), "Precio Coste"),
            "adults": parse_int(value(raw_row, "adultos"), "Adultos"),
            "children": parse_int(raw_row[children_index] if children_index < len(raw_row) else "", "Niños"),
            "rooms": room_count(raw_row[room_index] if room_index < len(raw_row) else ""),
            "state": value(raw_row, "estado").strip(),
            "line_status": line_status,
            "confirmation": raw_row[confirmation_index].strip() if confirmation_index < len(raw_row) else "",
        })

    records = []
    hotel_summary = defaultdict(lambda: {"reservations": 0, "rooms": 0, "value": Decimal("0")})
    for (localizer, hotel), lines in sorted(groups.items()):
        sale_dates = {line["sale_date"] for line in lines}
        checkins = {line["checkin"] for line in lines}
        checkouts = {line["checkout"] for line in lines}
        if len(sale_dates) != 1:
            raise ValueError(f"Data da reserva divergente nas linhas de {localizer} / {hotel}")
        sale_date = next(iter(sale_dates))
        checkin = min(checkins)
        checkout = max(checkouts)
        if checkout < checkin:
            raise ValueError(f"Checkout anterior ao check-in em {localizer}")
        total_value = sum((line["value"] for line in lines), Decimal("0"))
        rooms = sum(line["rooms"] for line in lines)
        clients = list(dict.fromkeys(line["client"] for line in lines if line["client"]))
        states = sorted({line["state"] for line in lines if line["state"]})
        confirmations = sorted({line["confirmation"] for line in lines if line["confirmation"]})
        record = {
            "dataVenda": sale_date.strftime("%d/%m/%Y"),
            "codigo": f"JUNIPER-{localizer}",
            "hotel": hotel,
            "canal": "Azul Viagens",
            "vendedor": "",
            "cliente": "; ".join(clients),
            "checkin": checkin.strftime("%d/%m/%Y"),
            "checkout": checkout.strftime("%d/%m/%Y"),
            "diarias": (checkout - checkin).days,
            "uhs": rooms,
            "adultos": sum(line["adults"] for line in lines),
            "criancas": sum(line["children"] for line in lines),
            "valorTotal": float(total_value.quantize(Decimal("0.01"))),
            "recebido": "",
            "aReceber": "",
            "formaPagamento": "",
            "parcelas": "",
            "status": "Confirmada",
            "fonte": "JUNIPER",
            "observacoes": f"Localizador Juniper: {localizer}; Estado: {', '.join(states)}; Estado linha: OK; Confirmação: {', '.join(confirmations)}; Componentes de estadia: {len(lines)}",
            "targetSheet": "teste lancamento_vendas",
        }
        records.append(record)
        hotel_summary[hotel]["reservations"] += 1
        hotel_summary[hotel]["rooms"] += rooms
        hotel_summary[hotel]["value"] += total_value

    total_value = sum((Decimal(str(record["valorTotal"])) for record in records), Decimal("0"))
    payload = {
        "summary": {
            "InputRows": input_rows,
            "SourceRows": source_rows,
            "ExcludedRows": excluded_rows,
            "ExcludedNonOkRows": excluded_non_ok_rows,
            "InputFirstSaleDate": min(input_dates).strftime("%d/%m/%Y") if input_dates else "",
            "InputLastSaleDate": max(input_dates).strftime("%d/%m/%Y") if input_dates else "",
            "Reservations": len(records),
            "TotalValue": float(total_value.quantize(Decimal("0.01"))),
            "ExpectedStartDate": args.expected_start,
            "ExpectedEndDate": args.expected_end,
            "Hotels": {
                hotel: {
                    "Reservations": values["reservations"],
                    "UHs": values["rooms"],
                    "Value": float(values["value"].quantize(Decimal("0.01"))),
                }
                for hotel, values in sorted(hotel_summary.items())
            },
        },
        "records": records,
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(payload["summary"], ensure_ascii=False))


if __name__ == "__main__":
    main()
