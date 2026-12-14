import os
import sqlite3
from pathlib import Path

DEFAULT_PATH = Path(__file__).resolve().parents[1] / 'cpq.sqlite3'


def connect(path=None):
    """Open the database using the given path, CPQ_DB or the default path."""
    db = sqlite3.connect(path or os.environ.get('CPQ_DB', str(DEFAULT_PATH)))
    db.row_factory = sqlite3.Row
    return db
