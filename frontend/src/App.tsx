import { useEffect, useRef, useState } from "react";
import { api } from "./services/api";
import type { Material, BookFormat, Order, Swatch, Validation } from "./types";
import SwatchConfiguration from "./pages/SwatchConfiguration";
import CostEstimation from "./pages/CostEstimation";
export const initialOrder: Order = {
  customer: "Pike demonstration",
  delivery_date: "",
  books: 100,
  format_id: "square300",
  required_swatches: 20,
  per_page: 9,
  swatches: [],
  margin: null,
  shipping: 0,
  activities: [],
  extra_costs: [],
};
/** Keep the order shared between configuration and costing. */
export default function App() {
  const [materials, setMaterials] = useState<Material[]>([]),
    [formats, setFormats] = useState<BookFormat[]>([]),
    [order, setOrder] = useState<Order>(initialOrder),
    [screen, setScreen] = useState("configuration"),
    [validation, setValidation] = useState<Validation | null>(null),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const nextId = useRef(1);
  useEffect(() => {
    Promise.all([
      api<Material[]>("materials"),
      api<BookFormat[]>("book-formats"),
      api<{ settings: { margin: string } }>("configuration"),
    ])
      .then(([m, f, c]) => {
        setMaterials(m);
        setFormats(f);
        setOrder((o) => ({ ...o, margin: Number(c.settings.margin) }));
        setReady(true);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!ready) return;
    setValidation(null);
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        api<Validation>("validate", order, controller.signal)
          .then((v) => {
            setValidation(v);
            setError("");
          })
          .catch((e) => {
            if (e.name !== "AbortError") setError(e.message);
          }),
      180,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [order, ready]);
  /** Add a swatch with a new ID and the chosen material details. */
  function addSwatch(material?: Material, customer?: Partial<Swatch>) {
    const swatch: Swatch = {
      id: `SW-${String(nextId.current++).padStart(3, "0")}`,
      material_id: material?.id ?? null,
      fabric: material?.fabric ?? "",
      colour: material?.colour ?? "",
      hex: material?.hex ?? "#b5a58d",
      pattern: material?.pattern ?? "Plain",
      usable_width: Number(material?.usable_width ?? 1400),
      thickness: Number(material?.thickness ?? 1),
      supplied: 0,
      allow_purchase: false,
      purchase_price: null,
      width: 80,
      height: 80,
      cutting: "auto",
      edge: "straight",
      ...customer,
    };
    setOrder((o) => ({ ...o, swatches: [...o.swatches, swatch] }));
  }
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-brand">PIKE TEXTILES</div>
        <div className="sidebar-subtitle">CPQ WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <button disabled title="Not available in this prototype">Dashboard</button>
          <button className="active" aria-current="page" onClick={() => setScreen("configuration")}>New quotation</button>
          <button disabled title="Not available in this prototype">Saved quotations</button>
          <button onClick={() => {
            setScreen("configuration");
            requestAnimationFrame(() => document.getElementById("material-catalogue")?.scrollIntoView({ behavior: "smooth", block: "start" }));
          }}>Material catalogue</button>
          <button disabled title="Not available in this prototype">Administration</button>
        </nav>
      </aside>
      <div className="workspace-content">
      <nav className="workflow-nav" aria-label="Quotation steps">
        <span className={screen === "configuration" ? "active" : ""}>
          01 <b>Swatch configuration</b>
        </span>
        <i>→</i>
        <span className={screen === "costing" ? "active" : ""}>
          02 <b>Cost estimation</b>
        </span>
        {/* <small>GBP · excluding VAT</small> */}
      </nav>
      <main>
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        {!ready ? (
          <p>{error
            ? "Catalogue and business configuration could not be loaded. Refresh the page to try again."
            : "Loading catalogue and business configuration…"}</p>
        ) : screen === "configuration" ? (
          <SwatchConfiguration
            {...{ materials, formats, order, setOrder, validation, addSwatch }}
            onContinue={() => {
              if (validation?.valid) setScreen("costing");
            }}
          />
        ) : (
          <CostEstimation
            order={order}
            setOrder={setOrder}
            onBack={() => setScreen("configuration")}
          />
        )}
      </main>
      </div>
    </div>
  );
}
