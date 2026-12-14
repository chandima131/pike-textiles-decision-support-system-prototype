from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field


class Swatch(BaseModel):
    id: str = Field(min_length=1)
    material_id: str | None = None
    fabric: str = ''
    colour: str = ''
    hex: str = '#b5a58d'
    pattern: str = 'Plain'
    usable_width: Decimal = Field(default=1400, gt=0)
    thickness: Decimal = Field(default=1, gt=0)
    supplied: Decimal = Field(default=0, ge=0)
    allow_purchase: bool = False
    purchase_price: Decimal | None = Field(default=None, ge=0)
    width: Decimal = Field(default=80, gt=0)
    height: Decimal = Field(default=80, gt=0)
    cutting: Literal['auto', 'standard', 'heavy', 'aligned'] = 'auto'
    edge: Literal['straight', 'pinked'] = 'straight'


class ActivityEdit(BaseModel):
    id: str
    name: str = Field(min_length=1)
    basis: Literal['order', 'swatch', 'page', 'book']
    labour_setup: Decimal = Field(ge=0)
    machine_setup: Decimal = Field(ge=0)
    labour_unit: Decimal = Field(ge=0)
    machine_unit: Decimal = Field(ge=0)
    factor: Decimal = Field(default=1, ge=1)
    removed: bool = False


class ExtraCost(BaseModel):
    name: str = Field(min_length=1)
    amount: Decimal = Field(ge=0)


class Order(BaseModel):
    customer: str = 'Pike demonstration'
    delivery_date: str = ''
    books: int = Field(default=100, gt=0, le=100000)
    format_id: str = 'square300'
    required_swatches: int = Field(default=20, gt=0)
    per_page: int = Field(default=9, gt=0)
    swatches: list[Swatch] = Field(default_factory=list, max_length=500)
    margin: Decimal | None = Field(default=None, ge=0, lt=1)
    shipping: Decimal = Field(default=0, ge=0)
    activities: list[ActivityEdit] = Field(default_factory=list)
    extra_costs: list[ExtraCost] = Field(default_factory=list)


class ValidationResult(BaseModel):
    valid: bool
    errors: list[str]
    warnings: list[str]
    pages: int
    physical_swatches: int


class CalculationResult(BaseModel):
    summary: dict
    materials: list[dict]
    material_groups: list[dict]
    activities: list[dict]
    direct_costs: list[dict]
    pricing: dict
