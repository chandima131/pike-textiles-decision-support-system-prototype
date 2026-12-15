# Pike Textiles CPQ

A Configure, Price and Quote (CPQ) prototype for Pike Textiles. The application allows designers to configure fabric sample books, estimate material and production costs, and calculate a proposed quotation.

The prototype uses demonstration pricing and production data rather than actual Pike Textiles business data.

## Live demo

[Open the application](https://pike-textiles-demo.chandimasamarakoon-samankumari.workers.dev/)

The application is deployed on Cloudflare Workers and Containers. The first request after a period of inactivity may take longer while the container starts.

## Technology stack

| Component | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI, Pydantic |
| Database | SQLite |
| Local deployment | Docker Compose, Nginx |
| Cloud deployment | Cloudflare Workers and Containers |
| Backend testing | pytest |

## Features

- Configure sample books using fabrics, colours, patterns and swatch dimensions.
- Validate book capacity and manufacturing constraints.
- Estimate material consumption, wastage and customer-supplied fabric requirements.
- Calculate labour, machine and consumable costs.
- Adjust production activities, direct charges, margin and shipping.
- Generate a proposed quotation with an itemised cost breakdown.
- Update pricing and configuration parameters independently of the user interface.

## Getting started

### Run with Docker

Docker Desktop must be running with Linux containers enabled.

From the project root:

```powershell
docker compose up --build -d --wait
```

For a new database, load the demonstration data:

```powershell
docker compose exec backend python scripts/seed_database.py --path /data/cpq.sqlite3
```

Open the application at http://localhost:8080/.

API documentation is available at http://localhost:8080/docs.

The SQLite database is stored in the `cpq_data` Docker volume. Container rebuilds do not reset the database. Running the seed script again replaces the existing data with demonstration values.

To view service status, inspect logs or stop the application:

```powershell
docker compose ps
docker compose logs --tail 100 -f
docker compose down
```

### Run locally without Docker

Requirements:

- Python 3.11 or later
- Node.js 22.12+ or 24+
- npm

From the project root, create a virtual environment and install the dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/scripts/seed_database.py
cd frontend
npm.cmd ci
cd ..
```

Start the backend:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

In a separate terminal, start the frontend:

```powershell
cd frontend
npm.cmd run dev
```

| Service | URL |
| --- | --- |
| Frontend | http://127.0.0.1:5173/ |
| API documentation | http://127.0.0.1:8000/docs |

Vite proxies API requests to FastAPI during local development.

## Architecture

The application separates presentation, configuration rules, costing logic and business data. The frontend collects order details and displays results. The backend validates the configuration and calculates the quotation using parameters retrieved from SQLite.

| Module | Responsibility |
| --- | --- |
| `frontend/src/pages/`, `App.tsx` | User interface and navigation |
| `backend/app/main.py` | API endpoints |
| `backend/app/models.py` | Request and response models |
| `backend/app/configuration.py` | Configuration validation and manufacturing rules |
| `backend/app/costing.py` | Material estimation, production time and pricing |
| `backend/app/database.py` | Database connections |
| `backend/app/repositories.py` | Data access |
| `backend/scripts/` | Database initialisation and parameter updates |

The configuration and costing modules do not depend directly on FastAPI or SQLite. They receive order details and business data through the application layer. Invalid configurations are rejected before costing.

## Business rules and pricing data

Material prices, book constraints, production rates and manufacturing rules are stored in SQLite rather than hard-coded in the frontend.

For example, the following commands update business parameters without modifying the application logic:

```powershell
.\.venv\Scripts\python.exe backend/scripts/update_parameter.py material-price MAT-001 36
.\.venv\Scripts\python.exe backend/scripts/update_parameter.py max-pages square300 2
.\.venv\Scripts\python.exe backend/scripts/update_parameter.py labour-rate labour 30
```

For the Docker deployment, run the update script inside the backend container:

```powershell
docker compose exec backend python scripts/update_parameter.py material-price MAT-001 36
```

The backend reads the current database values when validating an order or calculating a quotation. Refresh the browser to reload catalogue data; this also resets the current selection.

## Cost estimation

The quotation includes material costs, labour, machine time, consumables, additional charges, margin and shipping.

Material consumption is calculated in batches using swatch dimensions, fabric width, order quantity and the configured wastage allowance. Customer-supplied fabric reduces the amount that needs to be purchased.

Production time is calculated using setup time, processing time, order quantity and manufacturing complexity. Pattern alignment, fabric thickness and edge finishing can affect the applicable complexity factor.

## Project walkthrough

1. Click **Load 20-swatch example**. Defaults are 100 books, 20 swatches, a 300 × 300 mm book, nine swatches per page and 80 × 80 mm swatches.
2. Search the catalogue, edit a dimension, inspect the validation message, then restore 80 mm. The backend determines whether Continue is enabled.
3. Continue to costing: the order has 2,000 physical swatches(you can change this any time), three pages per book and 300 sample pages. Material consumption lists each variant's demand details inline, with about five rows visible. Scroll inside the table to see every material; the header and total material cost stay visible.
4. Add or edit an activity, add a direct charge, and change margin or shipping. The API recalculates automatically. Back preserves the selected configuration.
5. To demonstrate customer fabric, remove one selected swatch and add a customer material. Insufficient supply blocks costing until metres are increased or **Buy shortage** is selected with a known price.
   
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

## Testing

Run the backend tests from the project root after installing the required test dependencies:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

Run the frontend tests and production build:

```powershell
cd frontend
npm.cmd test
npm.cmd run build
```

Backend tests use temporary seeded SQLite databases. Frontend tests mock API responses, and an API integration test covers FastAPI and SQLite.

## Cloudflare deployment

The hosted demonstration uses Cloudflare Workers and Containers. Deployment files are maintained in the `cloudflare/` directory, separately from the local Docker Compose configuration.

The hosted database should be treated as demonstration storage unless persistent storage has been configured and verified. Container-local database changes may not survive container restarts.

## Known limitations

- Configurations are held in browser memory and are lost on page reload.
- Quotations are not saved or exported.
- Authentication, approval workflows and an administration interface are not implemented.
- Material estimation does not include optimised cutting layouts, pattern repeat losses, blade kerf or roll defects.
- Delivery dates are recorded but production scheduling and lead-time estimation are not implemented.
- Pricing and production rates are illustrative.

## Further development

For production use, SQLite could be replaced with PostgreSQL through the existing repository layer. A larger catalogue would benefit from indexed queries, server-side filtering and pagination.

An administration interface could allow authorised staff to maintain materials, manufacturing rules and pricing data. Versioned rules and quotation snapshots would preserve historical pricing, while authentication and audit records would support multi-user operation.
