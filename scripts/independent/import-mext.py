"""Run with python3 import-mext.py food.xlsx (openpyxl).
Source: https://www.mext.go.jp/content/20260327-mxt_kagsei-mext-000029402_02.xlsx
The public build uses the checked-in extract, never a live download.
"""
from pathlib import Path
import hashlib
import json
import re
import sys
import unicodedata

import openpyxl

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != '0d5a77077dd6cd91cbc2e6e317b8b218a38728c409eed452f1c10635a0d3099c':
    raise ValueError('Review column definitions and food numbers before changing editions')
table = openpyxl.load_workbook(source, read_only=True, data_only=True)['表全体']
# Stable order for v1 saved records. Keep energy and editable macros first.
columns = [6,9,12,20,18,60,7,11,23,24,25,26,27,28,29,30,31,33,34,35,36,42,43,44,48,49,50,51,52,53,54,55,56,57,58,8,10,13,15,16,19,21,22,37,38,39,40,41,45,46,47,59]
assert sorted(columns) == [i for i in range(6,61) if i not in (14,17,32)]


def value(cell):
    if cell is None or cell in ('-', '', '*'):
        return None
    raw = str(cell).strip('()†')
    if raw == 'Tr':
        return 'Tr'
    n = float(raw)
    assert n >= 0
    return int(n) if n.is_integer() else n


data = {}
for r in table.iter_rows(min_row=13, values_only=True):
    if not r[1]:
        continue
    name = re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', r[3])).strip()
    assert r[1] not in data
    data[r[1]] = [name, [value(r[i]) for i in columns]]
assert len(data) == 2538
out = Path(__file__).parent / 'pro' / 'composition.js'
with out.open('w', encoding='utf-8') as file:
    file.write('// 文部科学省「日本食品標準成分表（八訂）増補2023年」から引用。食品名の表記・数値形式を加工。生成元 import-mext.py\n')
    file.write('window.KondateComposition = {\n')
    for key, row in data.items():
        file.write(json.dumps(key)+':'+json.dumps(row, ensure_ascii=False, separators=(',', ':'))+',\n')
    file.write('};\n')

# Download the same URL with _02 replaced by the suffix, e.g. _04 as 04.xlsx.
supplements = [
    ('04','アミノ酸',range(7,31),'8786e8581e03ae25e2ecd770c48a8d1060e61ae6f7464cf1607614dcde543bc4'),
    ('09','脂肪酸',range(7,62),'435ab7125d3de26fba968de952b463b71d011c6b0f50e8966112293c521fd5fd'),
    ('13','糖類・でん粉など',[*range(6,14),15,16],'099bdadb4a980df503e7a3dd057e49a69b68315b67012a3358b9a6d06984e137'),
    ('14','食物繊維の内訳',range(5,13),'cde0c4d994cbca77fc1cc96aebdf5f5446ac18bbcdabb93b96c9ea36f5b2ba26'),
    ('15','有機酸',range(5,27),'2106a7583dd54baba85ae3d000bfd0476090236f3c6018f90bc3e44df4f896c5'),
]
with out.open('a', encoding='utf-8') as file:
    file.write('window.KondateDetails = [\n')
    for suffix,title,cols,digest in supplements:
        path=source.with_name(suffix+'.xlsx')
        assert hashlib.sha256(path.read_bytes()).hexdigest()==digest
        sheet=list(openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0].values)
        start=9 if suffix=='14' else 6
        labels=[sheet[3][i] for i in cols]
        if suffix=='14':
            labels=[('プロスキー変法・' if i<8 else 'AOAC法・')+(sheet[5][i] or '難消化性でん粉') for i in cols]
        labels=[s.replace('\n',' ').replace('；','・').strip() for s in labels]
        units=[sheet[start-1][i].split('/')[0].strip() for i in cols]
        assert set(units)<= {'mg','g'},units
        rows={}
        for r in sheet[start:]:
            if r[1] not in data:
                continue
            assert r[1] not in rows
            rows[r[1]]=[value(r[i]) for i in cols]
        print(title,len(rows),len(labels))
        file.write(json.dumps(dict(title=title,labels=labels,units=units),ensure_ascii=False)[:-1]+',"rows":{\n')
        for key,row in rows.items():
            file.write(json.dumps(key)+':'+json.dumps(row,separators=(',',':'))+',\n')
        file.write('}},\n')
    file.write('];\n')
