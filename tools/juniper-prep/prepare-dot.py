"""Prepare a Juniper audit ZIP for Portal upload; never sends or deletes data."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import unicodedata
import zipfile
from datetime import datetime, date, timedelta

HOTELS = {"SUEDS CABRALIA": "cabralia", "SUEDS PLAZA": "plaza",
          "SUEDS PREMIUM": "premium", "SUEDS SEGUNDO SOL": "segundo-sol"}

def require(ok, message):
    if not ok:
        raise ValueError(message)

def hotel(value):
    return "".join(c for c in unicodedata.normalize("NFD", value) if not unicodedata.combining(c)).strip().upper()

def instant(value):
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(result.tzinfo is not None, "Data da captura sem fuso")
    return result

def prepare(source, output, expected_zip_sha):
    raw = source.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == expected_zip_sha.lower(), "SHA-256 do ZIP divergente")
    with zipfile.ZipFile(source) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "ZIP com caminhos repetidos")
        require("manifest.json" in names, "Manifesto ausente")
        require(archive.getinfo("manifest.json").file_size <= 1000000, "Manifesto acima do limite")
        audit = json.loads(archive.read("manifest.json"))
        entries = audit.get("files", [])
        require(8 <= len(entries) <= 299, "Quantidade de XLS incompatível com a cobertura ou o limite de envio")
        period = audit["requestedPeriod"]
        require(date.fromisoformat(period["from"]) <= date.fromisoformat(period["to"]), "Período inválido")
        captured = instant(audit["capturedAt"])
        require(captured.timestamp() <= datetime.now().timestamp() + 60, "Captura no futuro")
        require(len({e["file"] for e in entries}) == len(entries), "Arquivo repetido")
        allowed = {"manifest.json", "xls/"} | {e["file"] for e in entries}
        require(set(names) <= allowed, "ZIP contém arquivos não previstos")
        payload, projected, combinations = {}, [], {}
        payload_size = 0
        for entry in entries:
            name = entry["file"]
            require(re.fullmatch(r"xls/[a-zA-Z0-9_. -]+\.xls", name) is not None, "Caminho XLS inválido")
            require(0 < archive.getinfo(name).file_size <= 32 * 1024 * 1024, "XLS acima do limite")
            payload_size += archive.getinfo(name).file_size
            require(payload_size <= 128 * 1024 * 1024, "Lote acima do limite")
            data = archive.read(name)
            require(len(data) == entry["bytes"] and hashlib.sha256(data).hexdigest() == entry["sha256"], "XLS divergente do manifesto")
            h, state = hotel(entry["hotel"]), entry["lineState"]
            require(h in HOTELS and state in ("OK", "Cancelada"), "Hotel/estado inválido")

            require(instant(entry["downloadedAt"]) <= captured + timedelta(milliseconds=999), "Horário do arquivo posterior à captura")
            q = entry["queryPeriod"]
            start, end = (date.fromisoformat(q[k]) for k in ("from", "to"))
            part = entry.get("period", {"from": max(period["from"], start.isoformat()),
                                        "to": min(period["to"], end.isoformat())})
            first, last = (date.fromisoformat(part[k]) for k in ("from", "to"))
            require(start <= first <= last <= end and period["from"] <= part["from"] <= part["to"] <= period["to"],
                    "Segmento fora da consulta ou do período solicitado")
            combinations.setdefault((h, state), []).append((first, last))
            require(type(entry["rowsInPeriod"]) is int and type(entry["rowsOriginal"]) is int and
                    0 <= entry["rowsInPeriod"] <= entry["rowsOriginal"] < 9000, "Contagem inválida")
            canonical = "juniper-{}-{}-{}-{}.xls".format(HOTELS[h], state.lower(), part["from"], part["to"])
            payload[canonical] = data
            projected.append(dict(file=canonical, hotel=h, lineFilter=state, period=part, queryPeriod=q,
                                  capturedAt=entry["downloadedAt"], inputRows=entry["rowsOriginal"],
                                  sourceRows=entry["rowsInPeriod"], sha256=entry["sha256"]))
        for h in HOTELS:
            for state in ("OK", "Cancelada"):
                cursor = date.fromisoformat(period["from"])
                for first, last in sorted(combinations.get((h, state), [])):
                    require(first == cursor, "Lacuna ou sobreposição no período por hotel e estado")
                    cursor = last + timedelta(days=1)
                require(cursor == date.fromisoformat(period["to"]) + timedelta(days=1),
                        "Cobertura incompleta por hotel e estado")
        totals = audit["totals"]
        require(type(totals["reservas"]) is int and type(totals["linhas"]) is int and
                0 < totals["reservas"] <= totals["linhas"] == sum(e["sourceRows"] for e in projected), "Totais inválidos")
        plan = dict(format="juniper-hotel-v1", period=period, capturedAt=audit["capturedAt"],
                    expectedCounts=dict(sourceRows=totals["linhas"], reservations=totals["reservas"]),
                    entries=sorted(projected, key=lambda e: e["file"]))
        payload["manifest.json"] = json.dumps(plan, ensure_ascii=False, separators=(",", ":")).encode()
        require(payload_size + len(payload["manifest.json"]) <= 128 * 1024 * 1024, "Lote acima do limite")
    # Validate everything before creating output. Existing directories are never overwritten.
    output.mkdir(mode=0o700, parents=False, exist_ok=False)
    for name, data in payload.items():
        with (output / name).open("xb") as handle:
            handle.write(data)
        (output / name).chmod(0o600)
    print(json.dumps(dict(prepared=True, files=len(payload), sourceRows=totals["linhas"], reservations=totals["reservas"])))

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--zip", required=True, type=Path)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        prepare(args.zip, args.output, args.sha256)
    except Exception as error:
        parser.exit(1, str(error) + "\n" if isinstance(error, ValueError) else "Preparação não concluída; originais preservados.\n")
