"""Génère src/data/ciqual.json à partir de la table Ciqual officielle (Anses).

    pip install openpyxl
    python scripts/make-ciqual.py Table_Ciqual_2025_FR_2025_11_03.xlsx

Fichier : https://ciqual.anses.fr/ → Téléchargement. Licence Ouverte ; source à citer :
« Anses. 2025. Table de composition nutritionnelle des aliments Ciqual ».
Valeurs pour 100 g. « traces » et « < x » valent 0. Un aliment dont les calories ou une macro manquent
est écarté : l'app ne doit pas afficher 0 pour une valeur inconnue.
"""
import json, sys
from pathlib import Path
from openpyxl import load_workbook

COLS = {
    'code': 'alim_code',
    'name': 'alim_nom_fr',
    'kcal': 'Energie, Règlement UE N° 1169/2011 (kcal/100 g)',
    'p': 'Protéines, N x 6.25 (g/100 g)',
    'c': 'Glucides (g/100 g)',
    'f': 'Lipides (g/100 g)',
}


def value(v):
    s = str(v if v is not None else '').strip()
    if s in ('', '-'):
        return None
    if s == 'traces' or s.startswith('<'):
        return 0
    n = float(s.replace(',', '.'))
    return int(n) if n == int(n) else n


def squash(s):
    """En-têtes coupés par des retours à la ligne selon le fichier : on compare lettres et chiffres seulement."""
    return ''.join(ch for ch in str(s or '') if ch.isalnum()).lower()


def find_table(book):
    for sheet in book.worksheets:
        rows = sheet.iter_rows(values_only=True)
        for _ in range(5):
            head = [squash(c) for c in next(rows, ())]
            if all(squash(c) in head for c in COLS.values()):
                return rows, {k: head.index(squash(c)) for k, c in COLS.items()}
    sys.exit('Colonnes introuvables : le format de la table a changé.')


rows, at = find_table(load_workbook(sys.argv[1], read_only=True, data_only=True))
foods, skipped = {}, 0
for r in rows:
    if not r[at['code']]:
        continue
    vals = [value(r[at[k]]) for k in ('kcal', 'p', 'c', 'f')]
    if None in vals:
        skipped += 1
        continue
    code = str(r[at['code']]).strip()
    foods[code] = [code, ' '.join(str(r[at['name']]).split()), *vals]

out = Path(__file__).parent.parent / 'src/data/ciqual.json'
lines = ',\n'.join(json.dumps(f, ensure_ascii=False, separators=(',', ':')) for f in sorted(foods.values(), key=lambda f: f[1]))
out.write_text(f'{{"source":"Anses. 2025. Table de composition nutritionnelle des aliments Ciqual","foods":[\n{lines}\n]}}\n', encoding='utf-8')
print(f'{len(foods)} aliments, {skipped} écartés (valeurs manquantes)')
