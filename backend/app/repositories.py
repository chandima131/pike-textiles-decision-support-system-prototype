from .database import connect


def load_data(path=None):
    with connect(path) as db:
        data = {table: [dict(r) for r in db.execute(f'SELECT * FROM {table}')]
                for table in ('materials', 'book_formats', 'production_activities',
                              'complexity_rules', 'cost_rates', 'pricing_settings')}
    data['settings'] = {r['key']: r['value'] for r in data.pop('pricing_settings')}
    return data
