"""Serve the interview frontend and existing API from one container."""
from pathlib import Path
import os
from fastapi.staticfiles import StaticFiles
from app.main import app

# API routes are registered before the static frontend mount.
static_dir = os.environ.get('CPQ_STATIC_DIR', str(Path(__file__).parent / 'static'))
app.mount('/', StaticFiles(directory=static_dir, html=True), name='frontend')
