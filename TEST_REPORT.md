# Executed test report

Date: 14 December 2026. Environment: Windows, portable Python 3.13.1, Node 26.8.1. All monetary values below are GBP. Sample data is illustrative.

## Automated runs

| Command | Observed result | Status |
| --- | --- | --- |
| `.runtime/python/python.exe -m pytest backend/tests -q` | 29 passed in 0.88 s; one upstream Starlette HTTPX deprecation warning | PASS |
| `npm.cmd test` in frontend | 8 passed, one test file, Vitest 5.1.2 | PASS |
| `npm.cmd run build` in frontend | TypeScript check and Vite 8.4.3 production build completed | PASS |
| Dependency audit during updated npm installation | 0 vulnerabilities reported | PASS |

An earlier backend run caught incorrect hand-added expected totals in three assertions. Independent minute and consumable sums were corrected (271 labour minutes and £437 including artwork); the final run above passed. An initial CSS build failure was corrected before the successful build.

## Backend scenarios

| Scenario | Expected result | Observed result | Status |
| --- | --- | --- | --- |
| 100 books × 20 positions, nine per page | 2,000 physical swatches; 3 pages/book; 300 pages | Exact match | PASS |
| Book capacity and permitted layout | Reject 55 positions, >6 pages, or 10/page on a 3×3 format | Business errors returned | PASS |
| Physical grid space | 84 mm width exceeds 83.333 mm cell | Validation error | PASS |
| Rectangular material yield | 17 across, 6 rows, 0.48 net m, 0.048 waste m, 0.6 purchase m, £10.80 | Exact Decimal match | PASS |
| Compatible repeat demand | 200 pieces consolidate into 12 rows and 1.1 purchase m | Exact match; pinked demand separates | PASS |
| Variant-specific price | Same dimensions at £18/m and £22/m cost £10.80 and £13.20 | Exact match | PASS |
| Customer material shortage | 0.3 m supply blocks; purchase permission alone still blocks without a price | Errors and warning | PASS |
| Customer shortage priced | £20/m price permits buying 0.3 m, cost £6 | Exact match | PASS |
| Sufficient customer fabric | 1 m supply permits costing with no purchase price and zero purchase | Valid; £0 material purchase | PASS |
| Complexity precedence | Thick → heavy 1.3; explicit alignment → aligned 1.5; pinked → 1.65 | Exact match; standard request cannot override thickness | PASS |
| Production quantities and setup | Cutting/labels per swatch, mounting per page, binding/packaging per book | Correct quantities; unused cutting has zero time | PASS |
| Separate labour/machine | Standard cutting 0.3 labour h, 1/6 machine h; full order £108.40 labour and £11 machine | Exact match | PASS |
| Custom per-order operation | (6 + 1×12×2)/60 = 0.5 labour h; machine 0.15 h | Exact match; removal excludes operation | PASS |
| Direct costs, margin, shipping | £437 direct incl. artwork; base sum; selling at 25% margin; add £12.34 shipping | Exact Decimal assertions | PASS |
| Invalid numeric inputs (13 cases) | Reject non-positive counts/dimensions/width/thickness, invalid margin, negative shipping/supply/price | Pydantic errors | PASS |
| Required information and IDs | Reject missing client details, unknown variant/format, duplicate swatch IDs, invalid fabric width | Validation errors | PASS |
| Database parameter changes | Price increase raises quotation; zero test capacity invalidates order; doubled labour rate yields £216.80 | All observed in isolated DB | PASS |
| FastAPI/SQLite integration | 24 materials, filter result, DB formats/settings, valid calculation, invalid requests 422 | Exact API assertions | PASS |

## React scenarios

These use React Testing Library with mocked API responses. They verify input state, requests, rendering and navigation; the quotation fixture is not independent evidence for backend arithmetic.

| Scenario | Expected result | Observed result | Status |
| --- | --- | --- | --- |
| Catalogue and filtering | Ivory appears; searching leaves one matching material | Match | PASS |
| Select/edit/remove | Adding creates SW-001; 90 mm shows API grid error; Continue disabled; removal clears row | Match | PASS |
| Customer material | Fabric/colour/supplied metres captured; buy shortage reveals price input | Match | PASS |
| ID uniqueness after removal | Next addition is SW-002 | Match | PASS |
| Configuration-to-costing workflow | API receives 20 configured swatches and 100 books; details show variant; Back preserves SW-020 | Match | PASS |
| Activity add/edit/remove | Inspection with 12 min/unit and 6 min setup is sent; removed flag sent | Match | PASS |
| Margin and shipping | Request sends 25% margin and £25 shipping; returned £519.40 displayed | Match | PASS |
| Extra direct cost | Artwork £30 included in request | Match | PASS |

## Local runtime and browser checks

FastAPI started successfully on 127.0.0.1:8000 and Vite on 127.0.0.1:5173. Chrome loaded the live catalogue from the running API. Clicking **Load 20-swatch example** produced 20 rows, a populated 3×3 colour preview, 3 pages, 2,000 physical swatches, “Configuration ready” and an enabled Continue button. The configuration screen was visually inspected at desktop width.

The user stopped Computer Use with Escape before the manual costing-screen check. Manual verification of that screen, mobile layout and exact SVG matching is therefore **not completed**. Automated React navigation/costing tests and the backend calculation/API tests above passed. No claim is made that a full manual end-to-end browser pass occurred.
