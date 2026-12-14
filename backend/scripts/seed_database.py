import argparse
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database import connect, DEFAULT_PATH


def seed(path=DEFAULT_PATH):
    """Delete existing tables and fill them with demonstration data."""
    with connect(path) as db:
        db.executescript('''
        DROP TABLE IF EXISTS materials;
        DROP TABLE IF EXISTS book_formats;
        DROP TABLE IF EXISTS production_activities;
        DROP TABLE IF EXISTS complexity_rules;
        DROP TABLE IF EXISTS cost_rates;
        DROP TABLE IF EXISTS pricing_settings;
        CREATE TABLE materials (id TEXT PRIMARY KEY, fabric TEXT, colour TEXT, hex TEXT, pattern TEXT, price TEXT, usable_width TEXT, thickness TEXT, wastage TEXT);
        CREATE TABLE book_formats (id TEXT PRIMARY KEY, name TEXT, width INTEGER, height INTEGER, usable_width INTEGER, usable_height INTEGER, max_pages INTEGER, rows INTEGER, columns INTEGER, spacing INTEGER);
        CREATE TABLE production_activities (id TEXT PRIMARY KEY, name TEXT, basis TEXT, labour_setup TEXT, machine_setup TEXT, labour_unit TEXT, machine_unit TEXT);
        CREATE TABLE complexity_rules (id TEXT PRIMARY KEY, field TEXT, operator TEXT, expected TEXT, activity TEXT, factor TEXT, priority INTEGER, active INTEGER);
        CREATE TABLE cost_rates (id TEXT PRIMARY KEY, description TEXT, unit TEXT, rate TEXT, basis TEXT);
        CREATE TABLE pricing_settings (key TEXT PRIMARY KEY, value TEXT);
        ''')
        colours = [('Ivory','#e7e0d0'),('Sand','#c9b895'),('Ochre','#ba8c39'),('Terracotta','#b46f56'),('Rose','#b58a88'),('Burgundy','#6b3542'),('Sage','#a0ab94'),('Olive','#6f7755'),('Forest','#365c4c'),('Teal','#427777'),('Sky','#9cbdca'),('Denim','#577a99'),('Navy','#283e60'),('Ink','#30394a'),('Slate','#717c84'),('Silver','#bdc0bc'),('Charcoal','#4c5052'),('Walnut','#735947'),('Clay','#a68b77'),('Natural','#d5c9ae'),('Coral','#ce826e'),('Moss','#808b63'),('Petrol','#386375'),('Pearl','#e2ddd6')]
        for i,(colour,hexcode) in enumerate(colours):
            family = i // 6
            db.execute('INSERT INTO materials VALUES (?,?,?,?,?,?,?,?,?)', (f'MAT-{i+1:03}', ['Linen Blend','Cotton Twill','Heritage Velvet','Woven Jacquard'][family], colour,hexcode,'Geometric' if family==3 else 'Plain',str([18,22,32,28][family]),'1400',str([0.7,1.1,2.2,1.4][family]),'0.10'))
        db.executemany('INSERT INTO book_formats VALUES (?,?,?,?,?,?,?,?,?,?)', [('square300','Square · 300 × 300 mm',300,300,270,270,6,3,3,10),('compact240','Compact · 240 × 240 mm',240,240,210,210,5,2,2,10)])
        db.executemany('INSERT INTO production_activities VALUES (?,?,?,?,?,?,?)', [
            ('standard','Standard cutting','swatch','10','5','0.08','0.05'),('heavy','Heavy fabric cutting','swatch','15','10','0.10','0.08'),('aligned','Pattern-aligned cutting','swatch','20','10','0.12','0.07'),('labelling','Labelling','swatch','5','0','0.03','0'),('mounting','Page mounting','page','10','0','0.5','0'),('binding','Binding','book','10','5','1.2','0.4'),('packaging','Packaging','book','5','0','0.5','0')])
        db.executemany('INSERT INTO complexity_rules VALUES (?,?,?,?,?,?,?,?)', [('aligned','cutting','eq','aligned','aligned','1.5',100,1),('heavy-option','cutting','eq','heavy','heavy','1.3',90,1),('thick','thickness','gte','2','heavy','1.3',80,1),('pattern','pattern','eq','Geometric','aligned','1.5',70,1),('default','thickness','gte','0','standard','1',0,1)])
        db.executemany('INSERT INTO cost_rates VALUES (?,?,?,?,?)', [('labour','Labour','hour','24','hour'),('machine','Machine','hour','12','hour'),('covers','Book covers','book','2.5','book'),('pages','Mounting pages','page','0.4','page'),('binding','Binding materials','book','0.65','book'),('labels','Labels','swatch','0.02','swatch'),('packaging','Packaging','book','0.5','book')])
        db.executemany('INSERT INTO pricing_settings VALUES (?,?)', [('margin','0.35'),('purchase_increment','0.1'),('customer_wastage','0.10'),('pinked_factor','1.1')])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Reset the demonstration database (destructive).')
    parser.add_argument('--path', default=str(DEFAULT_PATH))
    seed(parser.parse_args().path)
    print('Seeded demonstration database.')
