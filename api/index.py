"""Punto de entrada serverless (Vercel): expone la app FastAPI de backend/."""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.main import app  # noqa: F401,E402
