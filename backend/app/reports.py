"""Informes: Markdown estructurado + PDF (reportlab) + lista para CSV en main."""

import io
from datetime import datetime, timezone

SECTIONS = [
    "Resumen ejecutivo",
    "Pregunta de investigación",
    "Datos utilizados",
    "Fuentes",
    "Metodología",
    "Resultados",
    "Limitaciones",
    "Conclusiones",
]


def build_markdown(title: str, rtype: str, question: str, payload: dict) -> str:
    now = datetime.now(timezone.utc).isoformat()
    lines = [
        f"# {title}",
        "",
        f"- Tipo: {rtype}",
        f"- Generado: {now}",
        "- QUANTUM · Plataforma de investigación (no asesoramiento financiero)",
        "",
    ]
    lines += [
        "## 1. Resumen ejecutivo",
        payload.get("summary", "Sin resumen aportado."),
        "",
    ]
    lines += ["## 2. Pregunta de investigación", question or "—", ""]
    lines += ["## 3. Datos utilizados", payload.get("data_used", "—"), ""]
    lines += ["## 4. Fuentes"]
    for s in payload.get("sources", []):
        lines.append(f"- {s}")
    if not payload.get("sources"):
        lines.append("- (sin fuentes declaradas en la solicitud)")
    lines += ["", "## 5. Metodología", payload.get("methodology", "—"), ""]
    lines += ["## 6. Resultados"]
    results = payload.get("results_text", "")
    if isinstance(results, dict):
        for k, v in results.items():
            lines.append(f"- **{k}**: {v}")
    elif results:
        lines.append(str(results))
    else:
        lines.append("Ver payload adjunto en la aplicación (gráficos y tablas).")
    lines += [
        "",
        "## 7. Limitaciones",
        payload.get(
            "limitations",
            "Correlación ≠ causalidad. Datos históricos; sin garantía de futuro.",
        ),
        "",
    ]
    lines += ["## 8. Conclusiones", payload.get("conclusions", "—"), ""]
    lines.append("---")
    lines.append(
        "Generado por QUANTUM con datos reales trazables. Verifica siempre las cifras en la fuente original."
    )
    return "\n".join(lines)


def build_pdf(title: str, markdown_text: str) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

    buf = io.BytesIO()
    styles = getSampleStyleSheet()
    story = []
    for line in markdown_text.splitlines():
        if line.startswith("# "):
            story.append(Paragraph(line[2:], styles["Title"]))
        elif line.startswith("## "):
            story.append(Paragraph(line[3:], styles["Heading2"]))
        elif line.strip() in ("", "---"):
            story.append(Spacer(1, 6))
        else:
            txt = line.replace("&", "&amp;").replace("<", "&lt;")
            story.append(Paragraph(txt, styles["BodyText"]))
    SimpleDocTemplate(buf, pagesize=A4, title=title).build(story)
    return buf.getvalue()
