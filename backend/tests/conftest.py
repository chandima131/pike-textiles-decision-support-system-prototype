import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pytest
from scripts.seed_database import seed
from app.repositories import load_data
from app.models import Order, Swatch


@pytest.fixture
def database(tmp_path):
    path = tmp_path / 'test.sqlite3'
    seed(path)
    return path


@pytest.fixture
def data(database):
    return load_data(database)


@pytest.fixture
def order():
    return Order(required_swatches=1, swatches=[Swatch(id='SW-001', material_id='MAT-001')])
