"""Small, allowlisted interview helper; no arbitrary SQL from arguments."""
import argparse
import sys
from pathlib import Path
from decimal import Decimal
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database import connect

parser = argparse.ArgumentParser()
parser.add_argument('parameter', choices=['material-price', 'max-pages', 'labour-rate'])
parser.add_argument('identifier')
parser.add_argument('value', type=Decimal)
args = parser.parse_args()
if not args.value.is_finite() or args.value < 0:
    parser.error('Value must be finite and non-negative.')
if args.parameter == 'max-pages' and (args.value < 1 or args.value != args.value.to_integral_value()):
    parser.error('Maximum pages must be a positive integer.')
queries = {
    'material-price': 'UPDATE materials SET price=? WHERE id=?',
    'max-pages': 'UPDATE book_formats SET max_pages=? WHERE id=?',
    'labour-rate': "UPDATE cost_rates SET rate=? WHERE id=? AND id='labour'",
}
with connect() as db:
    cursor = db.execute(queries[args.parameter], (str(args.value), args.identifier))
    if cursor.rowcount != 1:
        parser.error('No matching parameter record found.')
print('Updated parameter. Recalculate or revalidate to see the change.')
