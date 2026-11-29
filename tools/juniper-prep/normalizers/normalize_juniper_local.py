"""Read the Juniper SpreadsheetML export for the local audit base only."""
import argparse
import hashlib
import json
import re
from decimal import Decimal
from datetime import timedelta
from pathlib import Path
from normalize_juniper_xls import read_rows, locate_header, find_column, text_key, parse_date, parse_decimal, parse_int, room_count

HOTELS = ['SUEDS CABRALIA', 'SUEDS PLAZA', 'SUEDS PREMIUM', 'SUEDS SEGUNDO SOL', 'SUEDS TRANCOSO']
HOTEL_KEYS = {text_key(h): h for h in HOTELS}
STATES = {'CON', 'OK', 'PAG', 'CAC', 'CAN'}
LINE_STATES = {'OK', 'CANCELADA'}


ENGLISH_HEADERS = {
    'bookingcode': 'Localizador', 'status': 'Estado', 'bookingdate': 'Fecha Reserva',
    'bookingholdername': 'Titular de la reserva', 'checkindate': 'Fecha entrada',
    'checkoutdate': 'Fecha salida', 'costprice': 'Precio Coste', 'costcurrency': 'Moneda Coste',
    'accommodation': 'Alojamiento', 'adults': 'Adultos', 'children': 'Niños',
    'room': 'Habitación', 'bookingelementstatus': 'Estado línea reserva',
    'statusconfirmation': 'Confirmación de estado',
}

def canonical_line(value):
    value = value.strip().upper()
    return 'CANCELADA' if value in {'CANCELLED', 'CANCELED'} else value

def locate_supported_header(rows):
    for index, row in enumerate(rows):
        keys = {text_key(value) for value in row}
        if ENGLISH_HEADERS.keys() <= keys:
            return index, [ENGLISH_HEADERS.get(text_key(value), value) for value in row]
    return locate_header(rows)


def normalize(file, start, end, expected_rows, line_filter=None, query_start=None, query_end=None):
    begin, finish = parse_date(start, 'Início'), parse_date(end, 'Fim')
    if begin > finish or expected_rows < -1:
        raise ValueError('Cobertura Juniper inválida')
    rows = read_rows(file)
    header, headers = locate_supported_header(rows)
    original_headers = rows[header]
    keys = [text_key(h) for h in headers]
    if len(set(keys)) != len(keys):
        raise ValueError('Colunas Juniper duplicadas')
    required = ['localizador', 'estado', 'fechareserva', 'titulardelareserva', 'fechaentrada', 'fechasalida', 'preciocoste', 'monedacoste', 'alojamiento', 'adultos']
    columns = {name: keys.index(name) for name in required if name in keys}
    if len(columns) != len(required):
        raise ValueError('Colunas Juniper incompletas')
    columns['line_state'] = find_column(headers, lambda k: k.startswith('estado') and k.endswith('reserva') and k != 'estado', 'Estado línea reserva')
    columns['children'] = find_column(headers, lambda k: k.startswith('ni') and len(k) <= 8, 'Niños')
    columns['room'] = find_column(headers, lambda k: k.startswith('habitaci') and 'hotel' not in k, 'Habitación reservada')
    columns['confirmation'] = find_column(headers, lambda k: k.startswith('confirmaci') and k.endswith('estado'), 'Confirmación de estado')
    query_begin = parse_date(query_start or start, 'Início consultado')
    query_finish = parse_date(query_end or end, 'Fim consultado')
    if query_begin > begin or query_finish < finish:
        raise ValueError('Consulta não cobre o período solicitado')
    records, totals, input_rows, excluded_rows, input_dates = [], {}, 0, 0, []
    for raw in rows[header + 1:]:
        if not any(str(v).strip() for v in raw):
            continue
        value = lambda name: raw[columns[name]] if columns[name] < len(raw) else ''
        code = value('localizador').strip()
        if not code or not re.fullmatch(r'[A-Za-z0-9-]+', code):
            raise ValueError('Localizador Juniper inválido')
        hotel = HOTEL_KEYS.get(text_key(value('alojamiento')))
        state, line_state = value('estado').strip(), canonical_line(value('line_state'))
        if hotel is None or state.upper() not in STATES or line_state.upper() not in LINE_STATES:
            raise ValueError('Hotel ou estados Juniper fora do escopo')
        if line_filter and line_state.upper() != line_filter.upper():
            raise ValueError('Arquivo pertence a outro estado de linha Juniper')
        sale = parse_date(value('fechareserva'), 'Fecha Reserva')
        checkin, checkout = parse_date(value('fechaentrada'), 'Fecha entrada'), parse_date(value('fechasalida'), 'Fecha salida')
        if checkout < checkin:
            raise ValueError('Datas Juniper fora do escopo')
        input_rows += 1
        input_dates.append(sale)
        # The exporter can include the following day even with an exact end filter.
        if not query_begin <= sale <= query_finish + timedelta(days=1):
            raise ValueError('Data de venda fora até da consulta ampliada')
        if value('monedacoste').strip().upper() != 'BRL':
            raise ValueError('Moeda Juniper diferente de BRL')
        amount = parse_decimal(value('preciocoste'), 'Precio Coste')
        if not amount.is_finite() or amount * 100 != (amount * 100).to_integral_value():
            raise ValueError('Valor Juniper sem precisão de centavos')
        cents = int(amount * 100)
        children = parse_int(value('children'), 'Niños')
        adults = parse_int(value('adultos'), 'Adultos')
        rooms = room_count(value('room'))
        if rooms < 1:
            raise ValueError('Quantidade de quartos Juniper inválida')
        if not begin <= sale <= finish:
            if query_start is None and query_end is None:
                raise ValueError('Datas Juniper fora do escopo')
            excluded_rows += 1
            continue
        record = dict(line=len(records)+1, code=code, hotel=hotel, state=state, lineState=line_state, confirmation=value('confirmation'), sold=sale.isoformat(), checkin=checkin.isoformat(), checkout=checkout.isoformat(), guest=value('titulardelareserva'), room=value('room'), rooms=rooms, adults=adults, children=children, cents=cents, raw={h: raw[i] if i < len(raw) else '' for i,h in enumerate(original_headers)})
        records.append(record)
        total = totals.setdefault(hotel, dict(lines=0, rooms=0, cents=0))
        total['lines'] += 1
        total['rooms'] += rooms
        total['cents'] += cents
    if expected_rows >= 0 and input_rows != expected_rows:
        raise ValueError(f'Exportação Juniper incompleta: {input_rows} linhas; tela: {expected_rows}')
    if not input_rows and expected_rows != 0:
        raise ValueError('Excel Juniper vazio não comprova ausência de reservas')
    return dict(start=start, end=end, sourceRows=len(records), inputRows=input_rows, excludedRows=excluded_rows, firstInputSaleDate=min(input_dates).isoformat() if input_dates else None, lastInputSaleDate=max(input_dates).isoformat() if input_dates else None, records=records, controls=totals, sha256=hashlib.sha256(Path(file).read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for name in ['input', 'output', 'expected-start', 'expected-end']:
        parser.add_argument('--'+name, required=True)
    parser.add_argument('--expected-rows', type=int, required=True)
    parser.add_argument('--line-state', choices=['OK','Cancelada'], required=True)
    parser.add_argument('--query-start', required=True)
    parser.add_argument('--query-end', required=True)
    args = parser.parse_args()
    result = normalize(args.input, args.expected_start, args.expected_end, args.expected_rows, args.line_state, args.query_start, args.query_end)
    Path(args.output).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps({k:v for k,v in result.items() if k!='records'}, ensure_ascii=False))
