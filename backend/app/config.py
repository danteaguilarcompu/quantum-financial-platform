import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
# En serverless (Vercel) el FS del proyecto es de solo lectura: usar /tmp efímero.
if os.getenv("VERCEL") or os.getenv("QUANTUM_DB_PATH"):
    DATA_DIR = Path(os.getenv("QUANTUM_DB_PATH", "/tmp/quantum-data"))
else:
    DATA_DIR = BACKEND_DIR / "data"
try:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    DATA_DIR = Path("/tmp/quantum-data")
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def _load_dotenv() -> None:
    env_file = BACKEND_DIR.parent / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


_load_dotenv()

DB_PATH = (
    DATA_DIR / "quantum.db"
    if DATA_DIR.name != "quantum-data" or not os.getenv("VERCEL")
    else DATA_DIR / "quantum.db"
)
SEC_USER_AGENT = os.getenv("SEC_USER_AGENT", "QUANTUM Research research@example.com")
FRED_API_KEY = os.getenv("FRED_API_KEY", "")
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "auto").lower()
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-sonnet-4-5")


def llm_status() -> dict:
    provider = None
    if LLM_PROVIDER == "openai" and OPENAI_API_KEY:
        provider = "openai"
    elif LLM_PROVIDER == "anthropic" and ANTHROPIC_API_KEY:
        provider = "anthropic"
    elif LLM_PROVIDER == "auto":
        provider = (
            "openai" if OPENAI_API_KEY else ("anthropic" if ANTHROPIC_API_KEY else None)
        )
    return {
        "configured": provider is not None,
        "provider": provider,
        "model": OPENAI_MODEL
        if provider == "openai"
        else (ANTHROPIC_MODEL if provider == "anthropic" else None),
        "openai_key": bool(OPENAI_API_KEY),
        "anthropic_key": bool(ANTHROPIC_API_KEY),
        "fred_api_key": bool(FRED_API_KEY),
    }
