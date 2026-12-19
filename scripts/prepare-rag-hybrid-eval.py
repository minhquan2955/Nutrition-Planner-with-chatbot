"""Create a reproducible retrieval fixture from NutriPlan's source data."""

import json
import re
import unicodedata
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]


def fold(value):
    return "".join(c for c in unicodedata.normalize("NFD", value) if not unicodedata.combining(c)).replace("đ", "d")


chunks = []
cases = []


def case(group, question, queries, evidence, expected):
    cases.append(dict(id=f"Q{len(cases) + 1:03}", group=group, question=question,
                      queries=list(dict.fromkeys([question, *queries])), evidence=evidence, expected=expected))


catalog = (ROOT / "docs/Du_lieu_100_mon_tra_cuu.md").read_text(encoding="utf-8")
for index, row in enumerate(line for line in catalog.splitlines() if line.startswith("| usda-fdc-")):
    code, name, state, energy, protein, fat, carbs = [part.strip() for part in row[1:-1].split("|")]
    code = code.removeprefix("usda-fdc-")
    chunks.append(dict(id=code, source="fndds-table", page=1,
                       content=f"Mã thực phẩm {code}. {name}. {state}. Trong 100 g phần ăn được: "
                               f"{energy} kcal, protein {protein} g, lipid {fat} g, carbohydrate {carbs} g."))
    if index < 20:
        case("code", f"Mã thực phẩm {code} có bao nhiêu kcal?", [f"mã {code} năng lượng"], code, f"{energy} kcal")
    elif index < 40:
        case("quantity", f"100 g {name} chứa bao nhiêu protein?", [f"{name} hàm lượng đạm"], code, f"{protein} g")
    elif index < 60:
        case("unaccented", fold(f"100 g {name} co bao nhieu kcal?"), [f"{name} năng lượng"], code, f"{energy} kcal")
    elif index < 70:
        case("general", f"Năng lượng trên mỗi 100 g {name} là bao nhiêu?", [], code, f"{energy} kcal")
    elif index < 80:
        case("follow-up", "Còn chất béo thì bao nhiêu?", [f"Mã thực phẩm {code} {name} lipid trên 100 g"],
             code, f"{fat} g")

transcriptions = json.loads((ROOT / "docs/corpus/phase3-transcriptions.json").read_text(encoding="utf-8"))
for page, content in transcriptions.items():
    chunks.append(dict(id=f"vn-{page}", source="vn-pdf", page=int(page), content=content))

fda = PdfReader(ROOT / "docs/fixtures/fda-food-allergies-2024.pdf")
for page in (1, 2):
    chunks.append(dict(id=f"fda-{page}", source="fda-pdf", page=page,
                       content=re.sub(r"\s+", " ", fda.pages[page - 1].extract_text()).strip()))

for question, rewrite, page, expected in [
    ("Theo FDA, mè có phải dị nguyên chính không?", "Is sesame a major food allergen according to FDA?", 1, "mè|vừng"),
    ("FDA nói nguồn dị nguyên được ghi ở đâu?", "Where are sources of major food allergens declared on the label?", 2, "thành phần|contains"),
    ("FDA liệt kê những triệu chứng dị ứng nào?", "FDA symptoms of food allergies", 2, "mề đay|phát ban|ho"),
    ("FDA có nêu đậu phộng không?", "peanuts FDA major food allergens", 1, "đậu phộng|lạc"),
    ("FDA có nêu đậu nành không?", "soybeans FDA major food allergens", 1, "đậu nành|đậu tương"),
]:
    case("bilingual", question, [rewrite], f"fda-{page}", expected)

for code in range(9900100, 9900115):
    case("missing", f"Mã thực phẩm {code} có bao nhiêu iốt trong 100 g?", [], None, None)

assert len(chunks) >= 100 and len(cases) == 100
target = ROOT / "backend/target"
target.mkdir(exist_ok=True)
(target / "rag-hybrid-fixture.json").write_text(
    json.dumps(dict(chunks=chunks, cases=cases), ensure_ascii=False, indent=2), encoding="utf-8")

historical = json.loads((ROOT / "docs/fixtures/rag-evidence-50-results.json").read_text(encoding="utf-8"))
legacy_cases = [
    dict(id=row["id"], group=row["corpus"], question=row["question"], queries=row["queries"],
         evidence=f'{row["corpus"]}-{row["page"]}', expected=row["evidence"])
    for row in historical["cases"]
]
(target / "rag-hybrid-legacy-fixture.json").write_text(
    json.dumps(dict(chunks=[chunk for chunk in chunks if chunk["source"].endswith("-pdf")], cases=legacy_cases),
               ensure_ascii=False, indent=2), encoding="utf-8")
