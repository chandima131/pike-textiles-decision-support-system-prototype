from decimal import Decimal as D
from math import ceil
from .models import ValidationResult


def material(swatch, data):
    """Get catalogue details or use the customer material details."""
    if swatch.material_id:
        return next((m for m in data['materials'] if m['id'] == swatch.material_id), None)
    return dict(id=f'CUSTOM-{swatch.id}', fabric=swatch.fabric, colour=swatch.colour,
                hex=swatch.hex, pattern=swatch.pattern, usable_width=swatch.usable_width,
                thickness=swatch.thickness, price=swatch.purchase_price,
                wastage=data['settings']['customer_wastage'])


def classify(swatch, mat, data):
    """Choose the cutting method and time multiplier from the matching rules."""
    facts = dict(thickness=D(str(mat['thickness'])), pattern=mat['pattern'], cutting=swatch.cutting)
    # Use the first matching rule, starting with the highest priority.
    for rule in sorted(data['complexity_rules'], key=lambda r: (-r['priority'], r['id'])):
        if not rule['active'] or rule['field'] not in facts:
            continue
        actual = facts[rule['field']]
        expected = D(rule['expected']) if rule['field'] == 'thickness' else rule['expected']
        if (rule['operator'] == 'eq' and actual == expected) or (rule['operator'] == 'gte' and actual >= expected):
            factor = D(rule['factor'])
            reason = rule['id']
            if swatch.edge == 'pinked':
                factor *= D(data['settings']['pinked_factor'])
                reason += ' + pinked edge'
            return rule['activity'], factor, reason
    return 'standard', D(1), 'Default classification'


def validate(order, data):
    """Check book capacity, swatch sizes and available fabric."""
    from .costing import consumption
    errors, warnings = [], []
    fmt = next((f for f in data['book_formats'] if f['id'] == order.format_id), None)
    pages = ceil(len(order.swatches) / order.per_page)
    if not fmt:
        errors.append('Choose a supported book format.')
    else:
        capacity = fmt['rows'] * fmt['columns']
        if order.per_page > capacity:
            errors.append(f'This format supports at most {capacity} swatches per page.')
        if pages > fmt['max_pages'] or order.required_swatches > fmt['max_pages'] * min(order.per_page, capacity):
            errors.append(f'Book capacity exceeded: maximum {fmt["max_pages"]} pages.')
        # Subtract the gaps before calculating the space for each swatch.
        cell_w = D(fmt['usable_width'] - (fmt['columns']-1)*fmt['spacing']) / fmt['columns']
        cell_h = D(fmt['usable_height'] - (fmt['rows']-1)*fmt['spacing']) / fmt['rows']
        for s in order.swatches:
            if s.width > cell_w or s.height > cell_h:
                errors.append(f'{s.id}: dimensions exceed grid cell {cell_w:.1f} × {cell_h:.1f} mm.')
    if len(order.swatches) != order.required_swatches:
        errors.append(f'Select exactly {order.required_swatches} distinct swatches ({len(order.swatches)} selected).')
    if len({s.id for s in order.swatches}) != len(order.swatches):
        errors.append('Swatch IDs must be unique.')
    for s in order.swatches:
        mat = material(s, data)
        if mat is None:
            errors.append(f'{s.id}: unknown material variant.')
        elif not mat['fabric'].strip() or not mat['colour'].strip() or not mat['pattern'].strip():
            errors.append(f'{s.id}: fabric, colour and pattern are required.')
        elif D(str(mat['usable_width'])) < s.width:
            errors.append(f'{s.id}: swatch exceeds usable fabric width.')
    if not errors:
        for row in consumption(order, data):
            if row['customer'] and row['purchase'] > 0:
                message = f'{", ".join(row["swatch_ids"])}: customer material short by {row["required_length"] - row["supplied"]:.3f} m.'
                warnings.append(message)
                # A fabric shortage needs permission to buy and a known price.
                if not row['purchase_allowed'] or row['unit_price'] is None:
                    errors.append(message + ' Supply more fabric or enable purchase with a known price.')
    return ValidationResult(valid=not errors, errors=errors, warnings=warnings, pages=pages, physical_swatches=order.books * len(order.swatches))

