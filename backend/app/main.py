from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from .models import Order, ValidationResult, CalculationResult
from .repositories import load_data
from .configuration import validate
from .costing import calculate

app = FastAPI(title='Pike Textiles CPQ')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173','http://127.0.0.1:5173'], allow_methods=['GET','POST'], allow_headers=['Content-Type'])


@app.get('/api/materials')
def materials(q: str = Query(default='')):
    return [m for m in load_data()['materials'] if q.lower() in f'{m["id"]} {m["fabric"]} {m["colour"]} {m["pattern"]}'.lower()]


@app.get('/api/book-formats')
def formats():
    return load_data()['book_formats']


@app.get('/api/configuration')
def configuration():
    data = load_data()
    return dict(settings=data['settings'], activities=data['production_activities'])


@app.post('/api/validate', response_model=ValidationResult)
def validation(order: Order):
    return validate(order, load_data())


@app.post('/api/calculate', response_model=CalculationResult)
def calculation(order: Order):
    data = load_data()
    result = validate(order, data)
    if not result.valid:
        raise HTTPException(status_code=422, detail=result.errors)
    return calculate(order, data)
