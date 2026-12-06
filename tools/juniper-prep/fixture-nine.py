"""Generate a nine-file Juniper audit ZIP containing invented SpreadsheetML rows only."""
from datetime import datetime
from pathlib import Path
import sys, json, hashlib, zipfile
from xml.etree import ElementTree as ET

def fixture(target):
    first, last = "2026-01-01", "2026-12-05"
    captured = "2026-12-06T06:05:00Z"
    headers = ["Booking code","Status","Booking date","Booking holder name","Checkin date","Checkout date","Cost price","Cost currency","Accommodation","Adults","Children","Room","Booking element status","Status confirmation"]
    ns = "urn:schemas-microsoft-com:office:spreadsheet"
    tag = lambda n: "{"+ns+"}"+n
    entries, eligible, distinct = [], 0, set()
    with zipfile.ZipFile(target,"x",zipfile.ZIP_DEFLATED) as z:
        for hotel in ["SUEDS CABRALIA","SUEDS PLAZA","SUEDS PREMIUM","SUEDS SEGUNDO SOL"]:
            for state in ["OK","Cancelada"]:
                split = hotel=="SUEDS CABRALIA" and state=="OK"
                ranges = [(first,"2026-06-30"),("2026-07-01",last)] if split else [(first,last)]
                for i,(start,end) in enumerate(ranges):
                    rows = [(start,"FICT02" if i else "FICT01")]
                    if hotel=="SUEDS PLAZA" and state=="OK": rows.append(("2026-12-06","FICT03"))
                    book=ET.Element(tag("Workbook"))
                    sheet=ET.SubElement(book,tag("Worksheet"),{tag("Name"):"Ficticio"})
                    table=ET.SubElement(sheet,tag("Table"))
                    def add(values):
                        row=ET.SubElement(table,tag("Row"))
                        for v in values:
                            cell=ET.SubElement(row,tag("Cell"))
                            ET.SubElement(cell,tag("Data"),{tag("Type"):"String"}).text=v
                    add(headers)
                    for sold,code in rows:
                        add([code,"CON",datetime.fromisoformat(sold).strftime("%d/%m/%Y"),"Pessoa ficticia","15/12/2026","16/12/2026","12.34","BRL",hotel,"2","0","1 x Apt",state,"OK"])
                        if start<=sold<=end: distinct.add((hotel,code)); eligible+=1
                    data=ET.tostring(book,encoding="utf-8",xml_declaration=True)
                    file="xls/ficticio-"+str(len(entries)+1)+".xls"
                    z.writestr(file,data)
                    entries.append(dict(file=file,hotel=hotel,lineState=state,downloadedAt=captured,queryPeriod={"from":start,"to":end},bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),rowsOriginal=len(rows),rowsInPeriod=1))
        assert len(entries)==9 and eligible==9 and len(distinct)==5
        audit=dict(requestedPeriod={"from":first,"to":last},capturedAt=captured,files=entries,totals={"linhas":eligible,"reservas":len(distinct)})
        z.writestr("manifest.json",json.dumps(audit))
if __name__=="__main__": fixture(Path(sys.argv[1]))
