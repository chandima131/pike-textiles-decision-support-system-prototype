import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Material, BookFormat, Order, Swatch, Validation } from "../types";
type Props = {
  materials: Material[];
  formats: BookFormat[];
  order: Order;
  setOrder: Dispatch<SetStateAction<Order>>;
  validation: Validation | null;
  addSwatch: (m?: Material, c?: Partial<Swatch>) => void;
  onContinue: () => void;
};
/** Edit swatches and preview the book. The backend checks the order. */
export default function SwatchConfiguration({
  materials,
  formats,
  order,
  setOrder,
  validation,
  addSwatch,
  onContinue,
}: Props) {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(0),
    [customer, setCustomer] = useState(false),
    [defaultW, setDefaultW] = useState(80),
    [defaultH, setDefaultH] = useState(80);
  const format = formats.find((f) => f.id === order.format_id)!;
  /** Update the order fields. */
  const patch = (p: Partial<Order>) => setOrder((o) => ({ ...o, ...p }));
  /** Update the swatch with the matching ID. */
  const edit = (id: string, p: Partial<Swatch>) =>
    setOrder((o) => ({
      ...o,
      swatches: o.swatches.map((s) => (s.id === id ? { ...s, ...p } : s)),
    }));
  const pages = Math.max(1, Math.ceil(order.swatches.length / order.per_page)),
    currentPage = Math.min(page, pages - 1);
  const filtered = materials.filter((m) =>
    `${m.id} ${m.fabric} ${m.colour} ${m.pattern}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <h1>Swatch configuration</h1>
        <p>
          Curate materials and define the sample book that brings them together.
        </p>
      </div>
      <section className="panel">
        <div className="section-title">
          <h2>Order & book configuration</h2>
          <span className="tag">01 / CONFIGURE</span>
        </div>
        <div className="form-grid">
          <label className="wide">
            Customer / reference
            <input
              value={order.customer}
              onChange={(e) => patch({ customer: e.target.value })}
            />
          </label>
          <label>
            Sample books
            <input
              aria-label="Sample books"
              type="number"
              min="1"
              value={order.books}
              onChange={(e) => patch({ books: Number(e.target.value) })}
            />
          </label>
          <label>
            Required delivery
            <input
              type="date"
              value={order.delivery_date}
              onChange={(e) => patch({ delivery_date: e.target.value })}
            />
          </label>
          <label className="wide">
            Book format
            <select
              value={order.format_id}
              onChange={(e) => {
                const f = formats.find((x) => x.id === e.target.value)!;
                patch({ format_id: f.id, per_page: f.rows * f.columns });
              }}
            >
              {formats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Distinct swatches
            <input
              type="number"
              min="1"
              value={order.required_swatches}
              onChange={(e) =>
                patch({ required_swatches: Number(e.target.value) })
              }
            />
          </label>
          <label>
            Swatches / page
            <input
              type="number"
              min="1"
              value={order.per_page}
              onChange={(e) =>
                patch({ per_page: Math.max(1, Number(e.target.value)) })
              }
            />
          </label>
          <label>
            Default width · mm
            <input
              type="number"
              min="1"
              value={defaultW}
              onChange={(e) => setDefaultW(Number(e.target.value))}
            />
          </label>
          <label>
            Default height · mm
            <input
              type="number"
              min="1"
              value={defaultH}
              onChange={(e) => setDefaultH(Number(e.target.value))}
            />
          </label>
        </div>
      </section>
      <div className="configuration-grid">
        <div>
          <section className="panel" id="material-catalogue">
            <div className="section-title">
              <h2>Material catalogue</h2>
              <div className="button-group">
                {order.swatches.length === 0 && (
                  <button
                    className="secondary"
                    onClick={() =>
                      materials
                        .slice(0, 20)
                        .forEach((m) =>
                          addSwatch(m, { width: defaultW, height: defaultH }),
                        )
                    }
                  >
                    Load 20-swatch example
                  </button>
                )}
                <button className="secondary" onClick={() => setCustomer(true)}>
                  + Add customer material
                </button>
              </div>
            </div>
            <input
              aria-label="Search materials"
              className="search"
              placeholder="Search fabric, colour or material ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="catalogue">
              {filtered.map((m) => (
                <button
                  className="material"
                  key={m.id}
                  onClick={() =>
                    addSwatch(m, { width: defaultW, height: defaultH })
                  }
                  aria-label={`Add ${m.fabric} ${m.colour}`}
                >
                  <span
                    className={`fabric-chip ${m.pattern === "Plain" ? "" : "pattern"}`}
                    style={{ backgroundColor: m.hex }}
                  />
                  <span>
                    <small>
                      {m.id} · {m.pattern}
                    </small>
                    <b>{m.fabric}</b>
                    <span>{m.colour}</span>
                    <small>
                      £{Number(m.price).toFixed(2)} / m · {m.thickness} mm ·{" "}
                      {m.usable_width} mm wide
                    </small>
                  </span>
                  <strong>+</strong>
                </button>
              ))}
            </div>
            {!filtered.length && <p>No matching materials.</p>}
          </section>
          <section className="panel">
            <div className="section-title">
              <h2>
                Selected swatches{" "}
                <span className="count">{order.swatches.length}</span>
              </h2>
              <span className="muted">Dimensions in mm</span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Swatch / material</th>
                    <th>Fabric & colour</th>
                    <th>W × H</th>
                    <th>Source</th>
                    <th>Cutting / edge</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {order.swatches.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <b>{s.id}</b>
                        <small>{s.material_id ?? "Customer material"}</small>
                      </td>
                      <td>
                        <span className="dot" style={{ background: s.hex }} />
                        {s.fabric}
                        <small>{s.colour}</small>
                      </td>
                      <td>
                        <div className="dimensions">
                          <input
                            aria-label={`${s.id} width`}
                            type="number"
                            min="1"
                            value={s.width}
                            onChange={(e) =>
                              edit(s.id, { width: Number(e.target.value) })
                            }
                          />
                          <span>×</span>
                          <input
                            aria-label={`${s.id} height`}
                            type="number"
                            min="1"
                            value={s.height}
                            onChange={(e) =>
                              edit(s.id, { height: Number(e.target.value) })
                            }
                          />
                        </div>
                      </td>
                      <td>
                        {s.material_id ? (
                          "Purchased"
                        ) : (
                          <>
                            <span>Customer</span>
                            <label>
                              Supplied m
                              <input
                                aria-label={`${s.id} supplied metres`}
                                type="number"
                                min="0"
                                step="0.1"
                                value={s.supplied}
                                onChange={(e) =>
                                  edit(s.id, {
                                    supplied: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={s.allow_purchase}
                                onChange={(e) =>
                                  edit(s.id, {
                                    allow_purchase: e.target.checked,
                                  })
                                }
                              />
                              Buy shortage
                            </label>
                            {s.allow_purchase && (
                              <label>
                                Price £/m
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={s.purchase_price ?? ""}
                                  onChange={(e) =>
                                    edit(s.id, {
                                      purchase_price:
                                        e.target.value === ""
                                          ? null
                                          : Number(e.target.value),
                                    })
                                  }
                                />
                              </label>
                            )}
                          </>
                        )}
                      </td>
                      <td>
                        <select
                          aria-label={`${s.id} cutting`}
                          value={s.cutting}
                          onChange={(e) =>
                            edit(s.id, { cutting: e.target.value })
                          }
                        >
                          <option value="auto">Automatic</option>
                          <option value="standard">Standard request</option>
                          <option value="heavy">Heavy fabric</option>
                          <option value="aligned">Pattern-aligned</option>
                        </select>
                        <select
                          aria-label={`${s.id} edge`}
                          value={s.edge}
                          onChange={(e) => edit(s.id, { edge: e.target.value })}
                        >
                          <option value="straight">Straight edge</option>
                          <option value="pinked">Pinked edge</option>
                        </select>
                      </td>
                      <td>
                        <button
                          className="icon"
                          aria-label={`Remove ${s.id}`}
                          onClick={() =>
                            patch({
                              swatches: order.swatches.filter(
                                (x) => x.id !== s.id,
                              ),
                            })
                          }
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!order.swatches.length && (
                <div className="empty">
                  Your collection starts here.
                  <small>Select colourways from the catalogue above.</small>
                </div>
              )}
            </div>
          </section>
        </div>
        <aside>
          <section className="panel preview-panel">
            <div className="section-title">
              <h2>Book preview</h2>
              <span className="tag">2D LAYOUT</span>
            </div>
            <p className="muted">{format.name}</p>
            <div className="book">
              <div
                className="book-page"
                style={{
                  gridTemplateColumns: `repeat(${format.columns},1fr)`,
                  gridTemplateRows: `repeat(${format.rows},1fr)`,
                }}
              >
                {Array.from(
                  { length: format.rows * format.columns },
                  (_, i) => {
                    const s =
                      i < order.per_page
                        ? order.swatches[currentPage * order.per_page + i]
                        : undefined;
                    return (
                      <div
                        key={i}
                        className="preview-cell"
                        style={{ background: s?.hex ?? "#f0f1f2" }}
                      >
                        {s?.id ?? "—"}
                      </div>
                    );
                  },
                )}
              </div>
            </div>
            <div className="pagination">
              <button
                aria-label="Previous preview page"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                ←
              </button>
              <span>
                Page {currentPage + 1} of {pages}
              </span>
              <button
                aria-label="Next preview page"
                disabled={currentPage >= pages - 1}
                onClick={() => setPage(currentPage + 1)}
              >
                →
              </button>
            </div>
            <dl>
              <div>
                <dt>Selected swatches</dt>
                <dd>
                  {order.swatches.length} / {order.required_swatches}
                </dd>
              </div>
              <div>
                <dt>Pages per book</dt>
                <dd>
                  {validation?.pages ?? "—"} / {format.max_pages}
                </dd>
              </div>
              <div>
                <dt>Physical swatches</dt>
                <dd>{validation?.physical_swatches.toLocaleString() ?? "—"}</dd>
              </div>
            </dl>
            <div
              className={validation?.valid ? "status good" : "status"}
              role="status"
            >
              {validation?.valid
                ? "✓ Configuration ready"
                : validation
                  ? "Configuration needs attention"
                  : "Checking configuration…"}
            </div>
            {validation?.errors.map((e, i) => (
              <p role="alert" className="validation" key={i}>
                {e}
              </p>
            ))}
            {validation?.warnings.map((e, i) => (
              <p className="warning" key={i}>
                {e}
              </p>
            ))}
            <button
              className="primary full"
              disabled={!validation?.valid}
              onClick={onContinue}
            >
              Continue to costing <span>→</span>
            </button>
            {/* <small className="muted">
              Capacity and manufacturing rules checked by the backend.
            </small> */}
          </section>
        </aside>
      </div>
      {customer && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-title"
          >
            <div className="section-title">
              <h2 id="customer-title">Add customer material</h2>
              <button
                className="icon"
                aria-label="Close customer material"
                onClick={() => setCustomer(false)}
              >
                ×
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                addSwatch(undefined, {
                  fabric: String(f.get("fabric")),
                  colour: String(f.get("colour")),
                  hex: String(f.get("hex")),
                  pattern: String(f.get("pattern")),
                  usable_width: Number(f.get("usable_width")),
                  thickness: Number(f.get("thickness")),
                  supplied: Number(f.get("supplied")),
                  width: Number(f.get("width")),
                  height: Number(f.get("height")),
                });
                setCustomer(false);
              }}
            >
              <div className="form-grid two">
                {[
                  ["fabric", "Fabric / reference", "text", ""],
                  ["colour", "Colour name", "text", ""],
                  ["pattern", "Pattern", "text", "Plain"],
                  ["hex", "Colour preview", "color", "#b5a58d"],
                  ["usable_width", "Usable width · mm", "number", "1400"],
                  ["thickness", "Thickness · mm", "number", "1"],
                  ["supplied", "Supplied fabric · m", "number", "0"],
                  ["width", "Swatch width · mm", "number", String(defaultW)],
                  ["height", "Swatch height · mm", "number", String(defaultH)],
                ].map(([name, label, type, value]) => (
                  <label key={name}>
                    {label}
                    <input
                      name={name}
                      type={type}
                      defaultValue={value}
                      required
                      min={name === "supplied" ? 0 : 0.01}
                      step="any"
                    />
                  </label>
                ))}
              </div>
              <p className="muted">
                Supplied metres are allocated to this swatch demand. Add each
                supplied length only once.
              </p>
              <button className="primary">Add material swatch</button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
