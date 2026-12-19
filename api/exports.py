"""Exports tabulaires : CSV compatible Excel (francais) et classeur .xlsx natif.

Le .xlsx est ecrit directement au format Office Open XML (zip + XML) pour
eviter une dependance supplementaire dans l'image de l'API.
"""
import csv
import io
import zipfile
from datetime import datetime, timezone
from xml.sax.saxutils import escape


def _texte_sur(v):
    """Neutralise l'injection de formule (=, +, -, @) a l'ouverture dans un tableur."""
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + v
    return v


def vers_csv(colonnes, lignes):
    """CSV separe par des points-virgules, avec BOM UTF-8 : s'ouvre tel quel dans Excel FR."""
    tampon = io.StringIO()
    w = csv.writer(tampon, delimiter=";", lineterminator="\r\n")
    w.writerow([titre for _, titre in colonnes])
    for ligne in lignes:
        w.writerow(["" if ligne.get(cle) is None else _texte_sur(ligne.get(cle)) for cle, _ in colonnes])
    return ("\ufeff" + tampon.getvalue()).encode("utf-8")


def _colonne(i):
    nom = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        nom = chr(65 + r) + nom
    return nom


def _cellule(ref, v, style=0):
    s = f' s="{style}"' if style else ""
    if isinstance(v, bool):
        v = int(v)
    if isinstance(v, (int, float)) and v == v:
        if not style and abs(v) >= 10_000:
            s = ' s="2"'                      # separateur de milliers pour les montants
        return f'<c r="{ref}"{s}><v>{v}</v></c>'
    if v is None or v == "":
        return f'<c r="{ref}"{s}/>'
    return f'<c r="{ref}"{s} t="inlineStr"><is><t xml:space="preserve">{escape(str(v))}</t></is></c>'


def vers_xlsx(colonnes, lignes, feuille="Export"):
    """Classeur avec en-tete en gras fige, filtre automatique et largeurs adaptees."""
    n = len(colonnes)
    largeurs = []
    for j, (cle, titre) in enumerate(colonnes):
        long = max([len(str(titre))] + [len(str(l.get(cle, "") or "")) for l in lignes[:500]])
        largeurs.append(min(max(long + 2, 8), 45))
    lignes_xml = ['<row r="1">' + "".join(_cellule(f"{_colonne(j)}1", t, 1)
                                          for j, (_, t) in enumerate(colonnes)) + "</row>"]
    for i, l in enumerate(lignes, start=2):
        lignes_xml.append(f'<row r="{i}">' + "".join(
            _cellule(f"{_colonne(j)}{i}", l.get(cle)) for j, (cle, _) in enumerate(colonnes)) + "</row>")
    derniere = f"{_colonne(n - 1)}{max(len(lignes) + 1, 1)}"
    cols = "".join(f'<col min="{j+1}" max="{j+1}" width="{w}" customWidth="1"/>' for j, w in enumerate(largeurs))
    feuille_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
        '</sheetView></sheetViews>'
        f'<cols>{cols}</cols><sheetData>{"".join(lignes_xml)}</sheetData>'
        f'<autoFilter ref="A1:{derniere}"/></worksheet>')
    nom_feuille = escape(feuille[:31])
    fichiers = {
        "[Content_Types].xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
            '</Types>'),
        "_rels/.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
            '</Relationships>'),
        "docProps/core.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
            'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
            f'<dc:title>{nom_feuille}</dc:title><dc:creator>ImmoAI Maroc</dc:creator>'
            f'<dcterms:created xsi:type="dcterms:W3CDTF">{datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}</dcterms:created>'
            '</cp:coreProperties>'),
        "xl/workbook.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<sheets><sheet name="{nom_feuille}" sheetId="1" r:id="rId1"/></sheets>'
            f'<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'{nom_feuille}\'!$A$1:${_colonne(n - 1)}${max(len(lignes) + 1, 1)}</definedName></definedNames>'
            '</workbook>'),
        "xl/_rels/workbook.xml.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            '</Relationships>'),
        "xl/styles.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
            '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
            '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
            '<fill><patternFill patternType="solid"><fgColor rgb="FF3730A3"/><bgColor indexed="64"/></patternFill></fill></fills>'
            '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
            '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
            '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
            '</styleSheet>'),
        "xl/worksheets/sheet1.xml": feuille_xml,
    }
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as z:
        for nom, contenu in fichiers.items():
            z.writestr(nom, contenu)
    return tampon.getvalue()
