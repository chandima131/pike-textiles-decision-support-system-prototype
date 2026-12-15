from decimal import Decimal as D, ROUND_HALF_UP, ROUND_CEILING
from math import ceil
from .configuration import material, classify


def consumption(order, data):
    """Calculate fabric needed, including waste and supplied fabric."""
    groups = {}
    for s in order.swatches:
        mat = material(s, data)
        if mat is None:
            continue
        activity, factor, reason = classify(s, mat, data)
        key = (mat['id'], s.width, s.height, activity, s.edge)
        if key not in groups:
            groups[key] = dict(mat=mat, swatches=[], activity=activity, factor=factor, reason=reason)
        groups[key]['swatches'].append(s)
    rows = []
    for group in groups.values():
        mat, swatches = group['mat'], group['swatches']
        s = swatches[0]
        across = int(D(str(mat['usable_width'])) // s.width)
        if across <= 0:
            continue
        quantity = order.books * len(swatches)
        # Round up to full cutting rows, then convert millimetres to metres.
        net = D(ceil(quantity / across)) * s.height / 1000
        waste = net * D(str(mat['wastage']))
        required = net + waste
        supplied = sum((x.supplied for x in swatches), D(0))
        shortage = max(D(0), required - supplied)
        increment = D(data['settings']['purchase_increment'])
        # Round the shortage up to the purchase step, such as 0.1 metres.
        purchase = (shortage / increment).to_integral_value(rounding=ROUND_CEILING) * increment
        rows.append(dict(swatch_ids=[x.id for x in swatches], material_id=mat['id'], fabric=mat['fabric'], colour=mat['colour'], quantity=quantity, net_length=net, wastage=waste, required_length=required, supplied=supplied, purchase=purchase, unit_price=mat['price'], activity=group['activity'], factor=group['factor'], reason=group['reason'], customer=not bool(s.material_id), purchase_allowed=all(x.allow_purchase for x in swatches)))
    return rows


def money(value):
    """Round money to two decimal places, rounding half a penny up."""
    return D(value).quantize(D('0.01'), rounding=ROUND_HALF_UP)


def calculate(order, data):
    """Calculate production costs, then apply margin and add shipping."""
    counts = dict(order=1, book=order.books, swatch=order.books*len(order.swatches), page=order.books*ceil(len(order.swatches)/order.per_page))
    materials = consumption(order, data)
    groups = {}
    cutting = {}
    for row in materials:
        row['cost'] = money(row['purchase'] * D(str(row['unit_price'] or 0)))
        g = groups.setdefault(row['fabric'], dict(fabric=row['fabric'], variants=0, required_length=D(0), purchase=D(0), cost=D(0)))
        g['variants'] += 1
        for key in ('required_length','purchase','cost'):
            g[key] += row[key]
        c = cutting.setdefault(row['activity'], dict(quantity=0, weighted=D(0), reasons=set()))
        c['quantity'] += row['quantity']
        c['weighted'] += row['quantity']*row['factor']
        c['reasons'].add(row['reason'])
    edits = {a.id:a for a in order.activities}
    activities = []
    specs = list(data['production_activities'])
    specs += [a.model_dump() for a in order.activities if a.id not in {x['id'] for x in specs}]
    for spec in specs:
        activity_id = spec['id']
        is_cutting = activity_id in ('standard','heavy','aligned')
        c = cutting.get(activity_id)
        quantity = c['quantity'] if c else (0 if is_cutting else counts[spec['basis']])
        factor = c['weighted']/quantity if c and quantity else D(1)
        reason = ', '.join(sorted(c['reasons'])) if c else 'Standard operation'
        edit = edits.get(activity_id)
        if edit:
            if edit.removed:
                continue
            spec = edit.model_dump()
            factor = edit.factor
            if not is_cutting:
                quantity = counts[spec['basis']]
            reason = 'Order-specific override'
        labour_setup, machine_setup, labour_unit, machine_unit = [D(str(spec[k])) for k in ('labour_setup','machine_setup','labour_unit','machine_unit')]
        # Add setup once, then processing time. Convert minutes to hours.
        labour_hours = (labour_setup + quantity*labour_unit*factor)/60 if quantity else D(0)
        machine_hours = (machine_setup + quantity*machine_unit*factor)/60 if quantity else D(0)
        activities.append(dict(id=activity_id,name=spec['name'],basis=spec['basis'],quantity=quantity,labour_setup=labour_setup,machine_setup=machine_setup,labour_unit=labour_unit,machine_unit=machine_unit,factor=factor,reason=reason,labour_hours=labour_hours,machine_hours=machine_hours))
    rates = {r['id']:D(r['rate']) for r in data['cost_rates']}
    for activity in activities:
        activity['labour_cost'] = money(activity['labour_hours'] * rates['labour'])
        activity['machine_cost'] = money(activity['machine_hours'] * rates['machine'])
    direct = [dict(name=r['description'],quantity=counts[r['basis']],unit_price=D(r['rate']),cost=money(counts[r['basis']]*D(r['rate']))) for r in data['cost_rates'] if r['basis'] in counts]
    direct += [dict(name=c.name,quantity=1,unit_price=c.amount,cost=money(c.amount)) for c in order.extra_costs]
    material_cost = sum((r['cost'] for r in materials),D(0))
    labour = money(sum((a['labour_hours'] for a in activities),D(0))*rates['labour'])
    machine = money(sum((a['machine_hours'] for a in activities),D(0))*rates['machine'])
    # Reconcile displayed activity amounts with the aggregate rounding used for pricing.
    labour_rounding = labour - sum((a['labour_cost'] for a in activities), D(0))
    machine_rounding = machine - sum((a['machine_cost'] for a in activities), D(0))
    other = sum((r['cost'] for r in direct),D(0))
    base = material_cost+labour+machine+other
    margin = order.margin if order.margin is not None else D(data['settings']['margin'])
    # A cost of GBP 100 with a 25% margin gives a price of GBP 133.33.
    selling = money(base/(1-margin))
    return dict(summary=dict(books=order.books,distinct_swatches=len(order.swatches),physical_swatches=counts['swatch'],per_page=order.per_page,pages_per_book=counts['page']//order.books,total_pages=counts['page']),materials=materials,material_groups=list(groups.values()),activities=activities,direct_costs=direct,pricing=dict(material=material_cost,labour=labour,machine=machine,labour_rate=rates['labour'],machine_rate=rates['machine'],labour_rounding=labour_rounding,machine_rounding=machine_rounding,other=other,base=base,per_book=money(base/order.books),margin=margin,selling=selling,shipping=money(order.shipping),quotation=selling+money(order.shipping)))

