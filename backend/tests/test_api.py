from fastapi.testclient import TestClient
from app.main import app


def test_api_workflow(database,monkeypatch):
    monkeypatch.setenv('CPQ_DB',str(database))
    with TestClient(app) as client:
        materials=client.get('/api/materials').json()
        assert len(materials)==24
        assert len(client.get('/api/materials?q=ivory').json())==1
        assert client.get('/api/book-formats').json()[0]['max_pages']==6
        assert client.get('/api/configuration').json()['settings']['margin']=='0.35'
        order={'required_swatches':1,'swatches':[{'id':'S1','material_id':'MAT-001'}]}
        assert client.post('/api/validate',json=order).json()['valid']
        r=client.post('/api/calculate',json=order)
        assert r.status_code==200
        assert r.json()['pricing']['material']=='10.80'
        order['books']=0
        assert client.post('/api/calculate',json=order).status_code==422
        assert client.post('/api/calculate',json={'swatches':[]}).status_code==422
