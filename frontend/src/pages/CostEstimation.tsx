import { useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { api } from "../services/api";
import type { Order, Result, Activity } from "../types";
/** Display an amount in British pounds. */
export const gbp = (n: unknown) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
    Number(n),
  );
/** Show metres and hours to three decimal places. */
const fixed = (n: unknown) => Number(n).toFixed(3);
const calculationHours = (hours: number) =>
  new Intl.NumberFormat("en-GB", { maximumFractionDigits: 6 }).format(hours);
/** Show the waste allowance used in the calculated material demand. */
const wastePercentage = (material: Result["materials"][number]) =>
  new Intl.NumberFormat("en-GB", {
    style: "percent",
    maximumFractionDigits: 2,
  }).format(Number(material.wastage) / Number(material.net_length));
/** Show calculated costs and let the user adjust the order. */
export default function CostEstimation({
  order,
  setOrder,
  onBack,
}: {
  order: Order;
  setOrder: Dispatch<SetStateAction<Order>>;
  onBack: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [activity, setActivity] = useState<Activity | null>(null),
    [cost, setCost] = useState(false);
  const wasteRates = new Set(result?.materials.map(wastePercentage));
  const sharedWastePercentage = wasteRates.size === 1 ? [...wasteRates][0] : null;
  const totalLabourHours = result?.activities.reduce((sum, a) => sum + Number(a.labour_hours), 0) ?? 0;
  const totalMachineHours = result?.activities.reduce((sum, a) => sum + Number(a.machine_hours), 0) ?? 0;
  const labourRate = result?.pricing.labour_rate ?? 24;
  const machineRate = result?.pricing.machine_rate ?? 12;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () =>
        api<Result>("calculate", order, controller.signal)
          .then((r) => {
            setResult(r);
            setLoading(false);
          })
          .catch((e) => {
            if (e.name !== "AbortError") {
              setError(e.message);
              setLoading(false);
            }
          }),
      200,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [order]);
  /** Update order fields and request a new calculation. */
  const patch = (p: Partial<Order>) => setOrder((o) => ({ ...o, ...p }));
  /** Save an activity edit, matching it by ID. */
  const saveActivity = (a: Activity) =>
    setOrder((o) => ({
      ...o,
      activities: [...o.activities.filter((x) => x.id !== a.id), a],
    }));
  /** Open a new activity for editing. */
  const newActivity = () =>
    setActivity({
      id: `custom-${Date.now()}`,
      name: "Additional operation",
      basis: "order",
      labour_setup: 0,
      machine_setup: 0,
      labour_unit: 0,
      machine_unit: 0,
      factor: 1,
    });
  return (
    <>
      <button className="text-button" onClick={onBack}>
        ← Back to configuration
      </button>
      <div className="page-heading">
        {/* <div className="eyebrow">UNDERSTAND YOUR PRODUCTION</div> */}
        <h1>Cost estimation</h1>
        <p>
          Estimate built from your selected
          materials.
        </p>
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {loading && <p role="status">Recalculating quotation…</p>}
      {result && (
        <>
          <section className="summary-strip">
            {Object.entries(result.summary).map(([key, value]) => (
              <div key={key}>
                <span>
                  {
                    (
                      {
                        books: "Sample books",
                        distinct_swatches: "Swatches / book",
                        physical_swatches: "Physical swatches",
                        per_page: "Swatches / page",
                        pages_per_book: "Pages / book",
                        total_pages: "Sample pages",
                      } as Record<string, string>
                    )[key]
                  }
                </span>
                <strong>{Number(value).toLocaleString()}</strong>
              </div>
            ))}
          </section>
          <div className={`cost-grid ${loading || error ? "stale" : ""}`}>
            <div>
              <section className="panel">
                <div className="section-title">
                  <div>
                    <h2 id="material-consumption-title">Material consumption</h2>
                    <p className="muted">
                      All selected materials, with quantities, usage and costs.
                    </p>
                  </div>
                  <span className="count">{result.materials.length} material entries</span>
                </div>
                <p className="material-waste-note">
                  <strong>{sharedWastePercentage
                    ? `${sharedWastePercentage} waste allowance is included for all materials.`
                    : "Waste allowance is included for all materials at the configured rates."}</strong>{" "}
                  Required m = net m + waste m.
                </p>
                <div
                  className="table-scroll material-consumption-scroll"
                  role="region"
                  aria-labelledby="material-consumption-title"
                  aria-describedby={result.materials.length > 5 ? "material-scroll-hint" : undefined}
                  tabIndex={0}
                >
                  <table className="material-consumption-table" aria-label="Selected material consumption">
                    <thead>
                      <tr>
                        {[
                          "Swatch IDs", "Variant", "Material / colour", "Quantity",
                          "Net m", sharedWastePercentage ? `Waste m (${sharedWastePercentage})` : "Waste m", "Required m", "Supplied m",
                          "Purchase m", "£ / m", "Material cost",
                        ].map((heading) => <th scope="col" key={heading}>{heading}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {result.materials.map((m, i) => (
                        <tr key={i}>
                          <td className="material-swatch-ids">{m.swatch_ids.join(", ")}</td>
                          <td>{m.material_id}</td>
                          <td>
                            <b>{m.fabric}</b>
                            <small>{m.colour}</small>
                          </td>
                          <td>{m.quantity.toLocaleString()}</td>
                          <td>{fixed(m.net_length)}</td>
                          <td>{fixed(m.wastage)}</td>
                          <td>{fixed(m.required_length)}</td>
                          <td>{fixed(m.supplied)}</td>
                          <td>{fixed(m.purchase)}</td>
                          <td>{m.unit_price === null ? "—" : gbp(m.unit_price)}</td>
                          <td>{gbp(m.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row" colSpan={10}>Total material cost</th>
                        <td>{gbp(result.pricing.material)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {result.materials.length > 5 && (
                  <p id="material-scroll-hint" className="muted material-scroll-hint">
                    Scroll within the table to view all {result.materials.length} material entries.
                  </p>
                )}
              </section>
              <section className="panel">
                <div className="section-title">
                  <div>
                    <h2>Production time & complexity</h2>
                    <p className="muted">
                      Setup minutes + quantity × processing minutes ×
                      complexity. Cost = hours × hourly rate. L = labour; M = machine.
                    </p>
                  </div>
                  <button className="secondary" onClick={newActivity}>
                    + Add activity
                  </button>
                </div>
                <div className="table-scroll">
                  <table className="production" aria-label="Production time and costs">
                    <thead>
                      <tr>
                        <th>Activity / reason</th>
                        <th>Basis</th>
                        <th>Qty</th>
                        <th>
                          Setup L / M<br />
                          min
                        </th>
                        <th>
                          Unit L / M<br />
                          min
                        </th>
                        <th>Factor</th>
                        <th>Labour h</th>
                        <th>Machine h</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {result.activities.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <b>{a.name}</b>
                            <small>{a.reason}</small>
                          </td>
                          <td>{a.basis}</td>
                          <td>{a.quantity}</td>
                          <td>
                            {a.labour_setup} / {a.machine_setup}
                          </td>
                          <td>
                            {a.labour_unit} / {a.machine_unit}
                          </td>
                          <td>{Number(a.factor).toFixed(2)}×</td>
                          <td>{fixed(a.labour_hours)}</td>
                          <td>{fixed(a.machine_hours)}</td>
                          <td>
                            <button
                              className="text-button"
                              aria-label={`Edit ${a.name}`}
                              onClick={() => setActivity({ ...a })}
                            >
                              Edit
                            </button>
                            <button
                              className="icon"
                              aria-label={`Remove ${a.name}`}
                              onClick={() =>
                                saveActivity({ ...a, removed: true })
                              }
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row" colSpan={6}>Total production time and cost</th>
                        <td>{fixed(totalLabourHours)}</td>
                        <td>{fixed(totalMachineHours)}</td>
                        <td />
                      </tr>
                      <tr>
                        <th scope="row" colSpan={2}>
                          Labour cost
                          <small>Standard labour rate: {gbp(labourRate)} / hour</small>
                        </th>
                        <td colSpan={5} className="production-calculation">
                          {calculationHours(totalLabourHours)} hours × {gbp(labourRate)} / hour =
                        </td>
                        <td colSpan={2} className="production-cost">{gbp(result.pricing.labour)}</td>
                      </tr>
                      <tr>
                        <th scope="row" colSpan={2}>
                          Machine cost
                          <small>Assumed machine rate: {gbp(machineRate)} / hour</small>
                        </th>
                        <td colSpan={5} className="production-calculation">
                          {calculationHours(totalMachineHours)} hours × {gbp(machineRate)} / hour =
                        </td>
                        <td colSpan={2} className="production-cost">{gbp(result.pricing.machine)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className="muted">
                  Displayed hours are rounded; costs use the full calculated hours.
                </p>
                {order.activities.some((a) => a.removed) && (
                  <button
                    className="text-button"
                    onClick={() =>
                      patch({
                        activities: order.activities.filter((a) => !a.removed),
                      })
                    }
                  >
                    Restore removed activities
                  </button>
                )}
              </section>
              <section className="panel">
                <div className="section-title">
                  <h2>Other direct costs</h2>
                  <button className="secondary" onClick={() => setCost(true)}>
                    + Add cost
                  </button>
                </div>
                <table className="direct-costs" aria-label="Other direct costs">
                  <thead>
                    <tr>
                      <th>Cost item</th>
                      <th>Quantity</th>
                      <th>Unit cost</th>
                      <th>Total</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {result.direct_costs.map((c, i) => (
                      <tr key={i}>
                        <td>{c.name}</td>
                        <td>{c.quantity}</td>
                        <td>{gbp(c.unit_price)}</td>
                        <td>{gbp(c.cost)}</td>
                        <td>
                          {i >=
                            result.direct_costs.length -
                              order.extra_costs.length && (
                            <button
                              className="icon"
                              aria-label={`Remove cost ${c.name}`}
                              onClick={() =>
                                patch({
                                  extra_costs: order.extra_costs.filter(
                                    (_, j) =>
                                      j !==
                                      i -
                                        (result.direct_costs.length -
                                          order.extra_costs.length),
                                  ),
                                })
                              }
                            >
                              ×
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={3}>Total direct costs</th>
                      <td>{gbp(result.pricing.other)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </section>
            </div>
            <aside>
              <section className="panel pricing">
                <div className="eyebrow">YOUR ESTIMATE</div>
                <h2>Pricing summary</h2>
                <dl>
                  {[
                    ["Material costs", "material"],
                    ["Labour costs", "labour"],
                    ["Machine costs", "machine"],
                    ["Other direct costs", "other"],
                  ].map(([label, key]) => (
                    <div key={key}>
                      <dt>{label}</dt>
                      <dd>{gbp(result.pricing[key])}</dd>
                    </div>
                  ))}
                  <div className="subtotal">
                    <dt>Base production cost</dt>
                    <dd>{gbp(result.pricing.base)}</dd>
                  </div>
                  <div>
                    <dt>Production cost / book</dt>
                    <dd>{gbp(result.pricing.per_book)}</dd>
                  </div>
                </dl>
                <label>
                  Gross profit margin · %
                  <input
                    aria-label="Gross profit margin"
                    type="number"
                    min="0"
                    max="99.99"
                    step="0.1"
                    value={
                      order.margin === null
                        ? ""
                        : Number((order.margin * 100).toFixed(4))
                    }
                    onChange={(e) =>
                      patch({
                        margin:
                          e.target.value === ""
                            ? null
                            : Number(e.target.value) / 100,
                      })
                    }
                  />
                </label>
                <dl>
                  <div>
                    <dt>Product selling price</dt>
                    <dd>{gbp(result.pricing.selling)}</dd>
                  </div>
                </dl>
                <label>
                  Shipping charge · £
                  <input
                    aria-label="Shipping charge"
                    type="number"
                    min="0"
                    step="0.01"
                    value={order.shipping}
                    onChange={(e) =>
                      patch({ shipping: Number(e.target.value) })
                    }
                  />
                </label>
                <div className="quotation">
                  <span>PROPOSED QUOTATION</span>
                  <strong data-testid="quotation">
                    {loading || error
                      ? "Updating…"
                      : gbp(result.pricing.quotation)}
                  </strong>
                  <small>Excluding VAT · shipping included</small>
                </div>
                <p className="muted">
                  This estimate uses current database rates. Changes recalculate
                  automatically.
                </p>
                <div className="cost-assumptions" role="note" aria-label="Cost assumptions">
                  <p><strong>Assumptions</strong></p>
                  <ul>
                    <li>Labour rate: {gbp(labourRate)} / hour</li>
                    <li>Machine rate: {gbp(machineRate)} / hour</li>
                    <li>Material waste: {sharedWastePercentage ?? "varies by material"}</li>
                  </ul>
                  <p>
                    These assumptions will be editable in the manager portal,
                    which has not yet been built.
                  </p>
                </div>
              </section>
            </aside>
          </div>
        </>
      )}
      {activity && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-title"
          >
            <h2 id="activity-title">Production activity</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveActivity(activity);
                setActivity(null);
              }}
            >
              <div className="form-grid two">
                <label className="wide">
                  Activity name
                  <input
                    required
                    value={activity.name}
                    onChange={(e) =>
                      setActivity({ ...activity, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Calculation basis
                  <select
                    disabled={["standard", "heavy", "aligned"].includes(
                      activity.id,
                    )}
                    value={activity.basis}
                    onChange={(e) =>
                      setActivity({ ...activity, basis: e.target.value })
                    }
                  >
                    {["order", "swatch", "page", "book"].map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                </label>
                {(
                  [
                    "labour_setup",
                    "machine_setup",
                    "labour_unit",
                    "machine_unit",
                    "factor",
                  ] as const
                ).map((key) => (
                  <label key={key}>
                    {
                      {
                        labour_setup: "Labour setup · min",
                        machine_setup: "Machine setup · min",
                        labour_unit: "Labour / unit · min",
                        machine_unit: "Machine / unit · min",
                        factor: "Complexity factor",
                      }[key]
                    }
                    <input
                      type="number"
                      required
                      min={key === "factor" ? 1 : 0}
                      step="any"
                      value={activity[key]}
                      onChange={(e) =>
                        setActivity({
                          ...activity,
                          [key]: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setActivity(null)}
                >
                  Cancel
                </button>
                <button className="primary">Save activity</button>
              </div>
            </form>
          </section>
        </div>
      )}
      {cost && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cost-title"
          >
            <h2 id="cost-title">Additional direct cost</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                patch({
                  extra_costs: [
                    ...order.extra_costs,
                    {
                      name: String(f.get("name")),
                      amount: Number(f.get("amount")),
                    },
                  ],
                });
                setCost(false);
              }}
            >
              <label>
                Description
                <input name="name" required />
              </label>
              <label>
                Amount · £
                <input
                  name="amount"
                  type="number"
                  required
                  min="0"
                  step="0.01"
                />
              </label>
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setCost(false)}
                >
                  Cancel
                </button>
                <button className="primary">Add direct cost</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
