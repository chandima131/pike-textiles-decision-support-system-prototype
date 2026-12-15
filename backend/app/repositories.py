from .database import connect


TABLES = ('materials', 'book_formats', 'production_activities',
          'complexity_rules', 'cost_rates', 'pricing_settings')


class DatabaseEmptyError(RuntimeError):
    """The database has no schema or lacks data needed to create quotations."""

    def __init__(self):
        super().__init__('Database is empty. Load catalogue and business configuration data to continue.')


def load_data(path=None):
    """Load materials, formats, rules, rates and settings from the database."""
    with connect(path) as db:
        existing_tables = {r['name'] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        if not set(TABLES).issubset(existing_tables):
            raise DatabaseEmptyError()
        data = {table: [dict(r) for r in db.execute(f'SELECT * FROM {table}')]
                for table in TABLES}
    if any(not data[table] for table in ('materials', 'book_formats', 'cost_rates', 'pricing_settings')):
        raise DatabaseEmptyError()
    data['settings'] = {r['key']: r['value'] for r in data.pop('pricing_settings')}
    return data
