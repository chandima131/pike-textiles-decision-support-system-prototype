import sqlite3
import pytest
from fastapi.testclient import TestClient
from app.main import app
from scripts.seed_database import seed


def test_health_without_database(tmp_path, monkeypatch):
    path = tmp_path / 'missing.sqlite3'
    monkeypatch.setenv('CPQ_DB', str(path))
    with TestClient(app) as client:
        response = client.get('/api/health')
    assert response.status_code == 200
    assert response.json() == {'status': 'ok'}
    assert not path.exists()


def test_api_workflow(database,monkeypatch):
    monkeypatch.setenv('CPQ_DB',str(database))
    with TestClient(app) as client:
        materials=client.get('/api/materials').json()
        assert len(materials)==24
        assert len(client.get('/api/materials?q=ivory').json())==1
        assert client.get('/api/materials?q=not-in-the-catalogue').json()==[]
        assert client.get('/api/book-formats').json()[0]['max_pages']==6
        assert client.get('/api/configuration').json()['settings']['margin']=='0.35'
        order={'required_swatches':1,'swatches':[{'id':'S1','material_id':'MAT-001'}]}
        assert client.post('/api/validate',json=order).json()['valid']
        r=client.post('/api/calculate',json=order)
        assert r.status_code==200
        assert r.json()['pricing']['material']=='10.80'
        assert r.json()['pricing']['labour_rate']=='24'
        assert r.json()['pricing']['machine_rate']=='12'
        standard = next(a for a in r.json()['activities'] if a['id']=='standard')
        assert standard['labour_cost']=='7.20'
        assert standard['machine_cost']=='2.00'
        order['books']=0
        assert client.post('/api/calculate',json=order).status_code==422
        assert client.post('/api/calculate',json={'swatches':[]}).status_code==422


@pytest.mark.parametrize('state', [
    'missing', 'empty_file', 'schema_only', 'materials',
    'book_formats', 'cost_rates', 'pricing_settings',
])
def test_empty_database_message(tmp_path, monkeypatch, state):
    path = tmp_path / 'empty.sqlite3'
    if state == 'empty_file':
        path.touch()
    elif state != 'missing':
        seed(path)
        tables = ('materials', 'book_formats', 'production_activities',
                  'complexity_rules', 'cost_rates', 'pricing_settings') if state == 'schema_only' else (state,)
        with sqlite3.connect(path) as db:
            for table in tables:
                db.execute(f'DELETE FROM {table}')
    monkeypatch.setenv('CPQ_DB', str(path))
    order = {'required_swatches': 1, 'swatches': [{'id': 'S1', 'material_id': 'MAT-001'}]}

    with TestClient(app) as client:
        responses = [client.get(f'/api/{endpoint}')
                     for endpoint in ('materials', 'book-formats', 'configuration')]
        responses += [client.post(f'/api/{endpoint}', json=order)
                      for endpoint in ('validate', 'calculate')]

    for response in responses:
        assert response.status_code == 503
        assert response.json() == {
            'detail': 'Database is empty. Load catalogue and business configuration data to continue.'
        }
