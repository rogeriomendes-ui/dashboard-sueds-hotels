"""Prepare two original Juniper exports for the dedicated Portal form. No network."""
import argparse
import hashlib
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent / "normalizers"))
from normalize_juniper_local import normalize

HOTELS = {"SUEDS CABRALIA", "SUEDS PLAZA", "SUEDS PREMIUM", "SUEDS SEGUNDO SOL"}

def prepare(args):
    stamp = datetime.fromisoformat(args.captured_at.replace("Z", "+00:00"))
    if stamp.utcoffset() is None or stamp > datetime.now(timezone.utc) + timedelta(minutes=1):
        raise ValueError("Informe o horário original da captura com fuso.")
    # The collector's daily coverage starts on 2026-01-01 and ends yesterday in Brasília.
    first = date(2026, 1, 1)
    last = stamp.astimezone(timezone(timedelta(hours=-3))).date() - timedelta(days=1)
    if not args.query_from <= first <= last <= args.query_to:
        raise ValueError("O período consultado não cobre o período diário.")
    period = {"from": first.isoformat(), "to": last.isoformat()}
    query = {"from": args.query_from.isoformat(), "to": args.query_to.isoformat()}
    entries, keys, count = [], set(), 0
    output = args.output.resolve()
    if output.exists():
        raise ValueError("Escolha uma pasta nova para a cópia de transporte.")
    with TemporaryDirectory(dir=output.parent) as temp:
        ready = Path(temp) / "transporte"
        ready.mkdir(mode=0o700)
        for state, source, raw_count in (("OK", args.ok, args.rows_ok), ("Cancelada", args.cancelada, args.rows_cancelada)):
            if not 0 < raw_count < 9000:
                raise ValueError("Use a captura por hotel quando a consulta estiver vazia ou atingir 9.000 linhas.")
            if not 0 < source.stat().st_size <= 32 * 1024 * 1024:
                raise ValueError("Tamanho de XLS fora do limite.")
            data = source.read_bytes()
            name = f"juniper-{state}-{first}-{last}.xls"
            dest = ready / name
            dest.write_bytes(data)
            dates = [v.strftime("%d/%m/%Y") for v in (first,last,args.query_from,args.query_to)]
            parsed = normalize(dest, dates[0], dates[1], raw_count, state, dates[2], dates[3])
            digest = hashlib.sha256(data).hexdigest()
            if parsed["sha256"] != digest or {r["hotel"] for r in parsed["records"]} != HOTELS:
                raise ValueError("Cobertura incompleta dos quatro hotéis. Use o fluxo por hotel.")
            count += parsed["sourceRows"]
            keys.update((r["hotel"], r["code"]) for r in parsed["records"])
            entries.append(dict(file=name, lineFilter=state, period=period, queryPeriod=query,
                                capturedAt=args.captured_at, sha256=digest, inputRows=raw_count, sourceRows=parsed["sourceRows"]))
        counts = dict(sourceRows=count, reservations=len(keys))
        manifest = dict(format="juniper-consolidated-v1", period=period, capturedAt=args.captured_at,
                        entries=entries, expectedCounts=counts)
        (ready / "manifest.json").write_bytes(json.dumps(manifest, separators=(",", ":")).encode())
        spec = [dict(name=p.name, bytes=p.stat().st_size, sha256=hashlib.sha256(p.read_bytes()).hexdigest())
                for p in sorted(ready.iterdir(), key=lambda p: p.name.lower())]
        batch = hashlib.sha256(json.dumps(spec,separators=(",",":")).encode()).hexdigest()
        ready.rename(output)
    print(json.dumps(dict(hotels=4, rawRows=args.rows_ok+args.rows_cancelada, **counts, batchSha256=batch)))

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for flag in ("ok","cancelada","output"):
        p.add_argument("--" + flag, required=True, type=Path)
    for flag in ("rows-ok","rows-cancelada"):
        p.add_argument("--" + flag, required=True, type=int)
    for flag in ("query-from","query-to"):
        p.add_argument("--" + flag, required=True, type=date.fromisoformat)
    p.add_argument("--captured-at", required=True)
    try:
        prepare(p.parse_args())
    except (OSError, ValueError, RuntimeError, OverflowError) as error:
        # Source cells can occur in parser exceptions. Only expose the category.
        p.exit(1, "Falha na preparação do lote (" + type(error).__name__ + "). Confira os originais, o período e as contagens da tela.\n")
