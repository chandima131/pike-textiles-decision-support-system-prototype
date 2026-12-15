# Pike Textiles CPQ

A local interview prototype with connected Swatch Configuration and Cost Estimation screens. React/TypeScript collects inputs; FastAPI validates and calculates; SQLite holds the catalogue, book constraints, rules and rates. All sample prices and timings are illustrative.

## Run with Docker

Start Docker Desktop with Linux containers enabled. From the project root:

```powershell
docker compose up --build -d --wait
```

Open http://localhost:8080/. API documentation is at http://localhost:8080/docs. Nginx serves the built frontend and proxies API requests to FastAPI; a separate backend port is not published. To use another host port, set `$env:APP_PORT = '8081'` before starting Compose.

Docker stores SQLite in the `cpq_data` named volume at `/data/cpq.sqlite3`, separately from the local `backend/cpq.sqlite3` file. A fresh volume starts empty, and the page displays **Database is empty**. The API health check remains healthy so the page can display this message.

To load the demonstration catalogue for the first run:

```powershell
docker compose exec backend python scripts/seed_database.py --path /data/cpq.sqlite3
```

Refresh the page after seeding. Running this seed command again **resets all six tables** to demonstration data; container startup and rebuilds do not reseed the database.

View service status and logs, or stop the app:

```powershell
docker compose ps
docker compose logs --tail 100 -f
docker compose down
```

`docker compose down` preserves the database volume. To rebuild after code changes, run the startup command again. To change an existing parameter inside Docker:

```powershell
docker compose exec backend python scripts/update_parameter.py material-price MAT-001 36
```

## Run locally

Requirements: Python 3.11+ and Node.js 22.12+ (or 24+). Run commands from this project root in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/scripts/seed_database.py
cd frontend
npm.cmd ci
cd ..
```

The database seed command is required before the first run; installing dependencies does not create the catalogue tables. If your existing environment is named `venv`, substitute `.\venv\Scripts\python.exe` for `.\.venv\Scripts\python.exe` in these commands.

Start the backend:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

In a second terminal:

```powershell
cd frontend
npm.cmd run dev
```

Open http://127.0.0.1:5173/. API documentation: http://127.0.0.1:8000/docs. Stop each server with Ctrl+C. Vite proxies `/api` to FastAPI; the app needs no external services.

## Interview walkthrough

1. Click **Load 20-swatch example**. Defaults are 100 books, 20 swatches, a 300 × 300 mm book, nine swatches per page and 80 × 80 mm swatches.
2. Search the catalogue, edit a dimension, inspect the validation message, then restore 80 mm. The backend determines whether Continue is enabled.
3. Continue to costing: the order has 2,000 physical swatches, three pages per book and 300 sample pages. Material consumption lists each variant's demand details inline, with about five rows visible. Scroll inside the table to see every material; the header and total material cost stay visible.
4. Add or edit an activity, add a direct charge, and change margin or shipping. The API recalculates automatically. Back preserves the selected configuration.
5. To demonstrate customer fabric, remove one selected swatch and add a customer material. Insufficient supply blocks costing until metres are increased or **Buy shortage** is selected with a known price.

## Database initialisation and business changes

`backend/cpq.sqlite3` is created by the seed script. Running the script again **resets all six tables** to demonstration values. Use `--path another.sqlite3` for a separate database and set `CPQ_DB` to its path before starting the API.

For Question 5, update a parameter without editing React or calculation formulas:

```powershell
.\.runtime\python\python.exe backend/scripts/update_parameter.py material-price MAT-001 36
.\.runtime\python\python.exe backend/scripts/update_parameter.py max-pages square300 2
.\.runtime\python\python.exe backend/scripts/update_parameter.py labour-rate labour 30
```

The API reads SQLite for each request. On the costing screen, change shipping to trigger a fresh calculation after changing a price or rate. Return to configuration and change any input to revalidate the reduced two-page capacity. Refresh the browser to update catalogue price labels (refresh starts a new configuration). Reseed to restore defaults.

Equivalent SQL:

```sql
UPDATE materials SET price = '36' WHERE id = 'MAT-001';
UPDATE book_formats SET max_pages = 2 WHERE id = 'square300';
UPDATE cost_rates SET rate = '30' WHERE id = 'labour';
```

## Architecture

| Responsibility | Location |
| --- | --- |
| Inputs, navigation, preview, API results | `frontend/src/pages`, `App.tsx` |
| HTTP and request/response validation | `backend/app/main.py`, `models.py` |
| Book validation and manufacturing classification | `backend/app/configuration.py` |
| Material demand, activity time, costing and pricing | `backend/app/costing.py` |
| SQLite connections and data reads | `database.py`, `repositories.py` |
| Catalogue, formats, rules, rates and defaults | Six SQLite tables seeded by `scripts/seed_database.py` |

The engines receive an order and repository data; they do not query SQLite or depend on FastAPI. Pydantic rejects structurally invalid inputs, while the configuration engine reports business errors. Calculation is refused when configuration is invalid. The interface holds example input defaults, but authoritative constraints, prices and timings come from the backend.

## Calculation assumptions

- Each selected swatch is one design position per book. Demand is calculated in batches, without enumerating every physical swatch.
- Grid rows, columns, usable dimensions and gaps come from the selected format. Fewer swatches per page leave unused cells in that fixed grid. Every swatch must fit one cell; rotation and mixed-size nesting are outside scope.
- Across-width yield is `floor(usable width / swatch width)`. Cutting rows are `ceil(batch quantity / yield)`. Net metres are rows × height / 1,000. Add wastage, subtract supplied metres, then round the remaining purchase **up** to the configured increment (seed: 0.1 m).
- Demands combine only for the same variant, width, height, cutting classification and edge. Customer entries represent separate fabric lots and are allocated once each. Supplied quantities use metres; excess supply has no credit or resale value.
- No blade kerf, roll defects, orientation optimisation, pattern repeat losses or inventory tracking. Pattern alignment changes production complexity; wastage remains the material's configured allowance.
- Rules use only allowlisted fields (`cutting`, `thickness`, `pattern`) and operators (`eq`, `gte`). Highest priority wins; ties sort by rule ID. Seed order: explicit aligned 100, explicit heavy 90, thickness ≥ 2 mm 80, geometric pattern 70, standard 0. A standard request cannot override a thick-fabric requirement. Pinked edges multiply the chosen factor by the database setting.
- Cutting classifications are mutually exclusive. Setup is charged once per active activity per order, not per roll or colourway. Mixed complexities use a quantity-weighted factor, preserving the summed processing time. Unused cutting activities show zero hours.
- Labour and machine minutes are calculated separately: setup + quantity × unit minutes × factor. Below the total production time row, separate labour and machine cost calculations show the calculated hours multiplied by the configured hourly rate. The standard labour and assumed machine rates are labelled explicitly, and costs match the pricing summary. Order-specific edits intentionally override production defaults; removed activities can be restored.
- Consumables are separate from labour and machine time. The default direct costs are covers, mounting pages, binding materials, labels and packaging. Extra charges are flat order costs. The direct-cost table includes a total matching the pricing summary.
- Prototype assumptions are £24/hour for labour, £12/hour for machines and 10% material waste. The quotation panel lists these assumptions and identifies the manager portal as planned, not yet built. Rates returned by the API take precedence; the interface uses the standard hourly rates when an older API omits them.
- Python `Decimal` handles money. Material batch costs, direct line costs, aggregate labour and machine charges use half-up rounding to pennies. Sum those rounded amounts for base cost; divide by `1 − margin` and round the selling price; add rounded shipping. Margin must be ≥ 0 and < 100%. VAT is excluded.
- Required delivery is captured for reference; scheduling and lead-time promises are not implemented.

## Tests

```powershell
.\.runtime\python\python.exe -m pytest backend/tests -q
cd frontend
npm.cmd test
npm.cmd run build
```

The backend uses a freshly seeded temporary SQLite database per test. Frontend tests exercise React components with a mock HTTP boundary; an API integration test separately exercises FastAPI and SQLite. See `TEST_REPORT.md` for executed results and manual verification limits.

## Question 5: scaling beyond the prototype

SQLite keeps the demonstration easy to reset. A production application could use PostgreSQL behind the repository boundary. Indexed material variant tables plus database filtering and pagination would support thousands of catalogue records; this prototype loads its small catalogue into memory. Batched demand calculations already avoid iterating through all physical swatches.

Additional manufacturing conditions can extend the structured rule evaluator. Authorised administration interfaces would manage validated parameter changes. Transactional updates and a server database would support concurrent users; versioned rule/rate sets and immutable quotation snapshots would preserve historical pricing. Independent calculation modules make these changes testable without rebuilding the presentation layer. These production features are intentionally outside this prototype.

## Known limitations

Selections live in browser memory and survive screen navigation, but not reloads. There is no quotation persistence, export, approval workflow, authentication or administration UI. Catalogue data is a session snapshot; validation and costing read fresh database values. The supplied attachment contained the implementation brief, but no SVG files or architecture documents; the navy-and-white design follows the brief rather than a verified pixel-exact reference recreation.
