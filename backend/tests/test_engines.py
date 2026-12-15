from decimal import Decimal as D
import pytest
from pydantic import ValidationError
from app.configuration import validate, classify, material
from app.costing import calculate, consumption
from app.models import Order, Swatch, ActivityEdit, ExtraCost
from app.database import connect
from app.repositories import load_data


def test_example_counts(data):
    o=Order(swatches=[Swatch(id=f'SW-{i}', material_id=m['id']) for i,m in enumerate(data['materials'][:20])])
    assert validate(o,data).valid
    result=calculate(o,data)
    assert result['summary']==dict(books=100,distinct_swatches=20,physical_swatches=2000,per_page=9,pages_per_book=3,total_pages=300)


def test_capacity(data,order):
    assert validate(order,data).valid
    order.required_swatches=55
    assert any('capacity' in e for e in validate(order,data).errors)
    order.per_page=10
    assert any('at most 9' in e for e in validate(order,data).errors)


def test_actual_pages_exceed_limit(data):
    o=Order(required_swatches=55,swatches=[Swatch(id=str(i),material_id='MAT-001') for i in range(55)])
    assert not validate(o,data).valid


def test_grid_dimensions(data,order):
    order.swatches[0].width=D(84)
    assert any('grid cell' in e for e in validate(order,data).errors)


def test_material_independent_expected(data,order):
    # floor(1400/80)=17 across; ceil(100/17)=6 rows; 0.48m + 10%=0.528; round up to 0.6m.
    row=consumption(order,data)[0]
    assert row['net_length']==D('0.48')
    assert row['wastage']==D('0.048')
    assert row['purchase']==D('0.6')
    assert calculate(order,data)['pricing']['material']==D('10.80')


def test_compatible_consolidation(data,order):
    order.swatches.append(Swatch(id='SW-002',material_id='MAT-001'))
    rows=consumption(order,data)
    assert len(rows)==1
    assert rows[0]['quantity']==200
    assert rows[0]['purchase']==D('1.1')  # 12 rows * .08 * 1.1 -> 1.056m
    order.swatches[1].edge='pinked'
    assert len(consumption(order,data))==2


def test_variant_prices(data,order):
    order.swatches.append(Swatch(id='SW-002',material_id='MAT-007'))
    result=calculate(order,data)
    assert [r['cost'] for r in result['materials']]==[D('10.80'),D('13.20')]


def test_customer_supply_and_shortage(data):
    o=Order(required_swatches=1,swatches=[Swatch(id='C1',fabric='Client linen',colour='Ivory',supplied=D('0.3'))])
    assert not validate(o,data).valid
    assert validate(o,data).warnings
    o.swatches[0].allow_purchase=True
    assert not validate(o,data).valid  # an unknown price cannot be treated as zero
    o.swatches[0].purchase_price=D(20)
    assert validate(o,data).valid
    assert calculate(o,data)['pricing']['material']==D('6.00')  # .228m rounded up to .3m
    o.swatches[0].supplied=D(1)
    o.swatches[0].allow_purchase=False
    o.swatches[0].purchase_price=None
    assert validate(o,data).valid
    assert calculate(o,data)['pricing']['material']==0


def test_rules_precedence_and_edges(data,order):
    s=order.swatches[0]
    s.material_id='MAT-013'
    assert classify(s,material(s,data),data)[:2]==('heavy',D('1.3'))
    s.cutting='aligned'
    assert classify(s,material(s,data),data)[:2]==('aligned',D('1.5'))
    s.edge='pinked'
    assert classify(s,material(s,data),data)[1]==D('1.65')
    s.cutting='standard'
    assert classify(s,material(s,data),data)[0]=='heavy'  # material constraint still applies


def test_production_setup_units_and_rates(data,order):
    r=calculate(order,data)
    activities={a['id']:a for a in r['activities']}
    assert activities['standard']['quantity']==100
    assert activities['mounting']['quantity']==100
    assert activities['binding']['quantity']==100
    assert activities['standard']['labour_hours']==D('0.3')  # (10 + 100*.08)/60
    assert activities['standard']['machine_hours']==D(10)/60
    assert activities['heavy']['labour_hours']==0
    assert activities['standard']['labour_cost']==D('7.20')
    assert activities['standard']['machine_cost']==D('2.00')
    assert activities['heavy']['labour_cost']==D('0.00')
    assert activities['heavy']['machine_cost']==D('0.00')
    # Labour minutes: 18 cutting + 8 labels + 60 mounting + 130 binding + 55 packaging = 271.
    assert r['pricing']['labour']==D('108.40')
    assert r['pricing']['machine']==D('11.00')
    assert r['pricing']['labour_rate']==D('24')
    assert r['pricing']['machine_rate']==D('12')
    assert r['pricing']['labour_rounding']==0
    assert r['pricing']['machine_rounding']==0


@pytest.mark.parametrize('labour_minutes,machine_minutes,adjustment', [
    ('0.015', '0.03', '-0.01'),
    ('0.009', '0.018', '0.01'),
])
def test_activity_costs_reconcile_with_aggregate_rounding(data, order, labour_minutes, machine_minutes, adjustment):
    order.activities = [ActivityEdit(
        id=f'custom-{i}', name=f'Inspection {i}', basis='order',
        labour_setup=D(labour_minutes), machine_setup=D(machine_minutes),
        labour_unit=0, machine_unit=0,
    ) for i in range(2)]
    result = calculate(order, data)

    assert result['pricing']['labour'] == D('108.41')
    assert result['pricing']['machine'] == D('11.01')
    for kind in ('labour', 'machine'):
        assert result['pricing'][f'{kind}_rounding'] == D(adjustment)
        displayed_sum = sum((a[f'{kind}_cost'] for a in result['activities']), D(0))
        assert displayed_sum + D(adjustment) == result['pricing'][kind]


def test_margin_shipping_and_costs(data,order):
    order.margin=D('0.25');order.shipping=D('12.34')
    order.extra_costs=[ExtraCost(name='Artwork',amount=D(30))]
    r=calculate(order,data)['pricing']
    assert r['other']==D('437.00')  # 250+40+65+2+50+30
    assert r['base']==sum(r[k] for k in ('material','labour','machine','other'))
    assert r['selling']==(r['base']/D('.75')).quantize(D('.01'))
    assert r['quotation']==r['selling']+D('12.34')


def test_custom_activity_bases_and_removal(data,order):
    order.activities=[ActivityEdit(id='custom',name='Inspection',basis='order',labour_setup=6,machine_setup=3,labour_unit=12,machine_unit=3,factor=2)]
    a=calculate(order,data)['activities'][-1]
    assert a['quantity']==1
    assert a['labour_hours']==D('.5')
    assert a['machine_hours']==D('.15')
    assert a['labour_cost']==D('12.00')
    assert a['machine_cost']==D('1.80')
    order.activities[0].removed=True
    assert not any(a['id']=='custom' for a in calculate(order,data)['activities'])


@pytest.mark.parametrize('values',[{'books':0},{'books':-1},{'required_swatches':0},{'per_page':0},{'margin':1},{'margin':-1},{'shipping':-1}])
def test_invalid_order_values(values):
    with pytest.raises(ValidationError):Order(**values)


@pytest.mark.parametrize('values',[{'width':0},{'height':-2},{'usable_width':0},{'thickness':0},{'supplied':-1},{'purchase_price':-1}])
def test_invalid_swatch_values(values):
    with pytest.raises(ValidationError):Swatch(id='test',**values)


def test_missing_material_and_duplicate_ids(data,order):
    order.swatches[0].material_id='missing'
    assert not validate(order,data).valid
    order.swatches.append(order.swatches[0])
    assert any('unique' in e for e in validate(order,data).errors)
    order.swatches=[Swatch(id='client')]
    assert any('required' in e for e in validate(order,data).errors)


def test_fabric_width_and_unknown_format(data,order):
    order.swatches=[Swatch(id='C',fabric='A',colour='B',usable_width=70)]
    assert any('fabric width' in e for e in validate(order,data).errors)
    order.format_id='missing'
    assert not validate(order,data).valid


def test_database_price_capacity_rate_updates(database,data,order):
    before=calculate(order,data)['pricing']['quotation']
    with connect(database) as db:
        db.execute("UPDATE materials SET price='36' WHERE id='MAT-001'")
    assert calculate(order,load_data(database))['pricing']['quotation']>before
    with connect(database) as db:
        db.execute("UPDATE book_formats SET max_pages=0 WHERE id='square300'")
        db.execute("UPDATE cost_rates SET rate='48' WHERE id='labour'")
    updated=load_data(database)
    assert not validate(order,updated).valid
    recalculated=calculate(order,updated)
    assert recalculated['pricing']['labour']==D('216.80')
    assert recalculated['pricing']['labour_rate']==D('48')
    assert next(a for a in recalculated['activities'] if a['id']=='standard')['labour_cost']==D('14.40')
