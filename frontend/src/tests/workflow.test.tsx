import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../App";
import type { Order, Result } from "../types";
const materials = Array.from({ length: 24 }, (_, i) => ({
  id: `MAT-${String(i + 1).padStart(3, "0")}`,
  fabric: "Linen Blend",
  colour: i === 0 ? "Ivory" : `Colour ${i + 1}`,
  hex: "#ded5c2",
  pattern: "Plain",
  price: "18",
  usable_width: "1400",
  thickness: "0.7",
  wastage: "0.1",
}));
const formats = [
  {
    id: "square300",
    name: "Square · 300 × 300 mm",
    rows: 3,
    columns: 3,
    max_pages: 6,
    usable_width: 270,
    usable_height: 270,
    spacing: 10,
  },
];
const calls: Order[] = [];
function response(o: Order): Result {
  const quantities: Record<string, number> = {
    order: 1, book: o.books, swatch: o.books * o.swatches.length,
    page: o.books * Math.ceil(o.swatches.length / o.per_page),
  };
  const activities: Result["activities"] = [
    {
      id: "labelling", name: "Labelling", basis: "swatch",
      labour_setup: 10, machine_setup: 5, labour_unit: 2.4, machine_unit: 0.45,
      factor: 1, quantity: 100, reason: "Standard operation",
      labour_hours: 100 / 24, machine_hours: 10 / 12,
      labour_cost: 100, machine_cost: 10,
    },
    ...o.activities.filter((a) => !a.removed).map((a) => {
      const quantity = quantities[a.basis] ?? 1;
      const labour_hours = (a.labour_setup + quantity * a.labour_unit * a.factor) / 60;
      const machine_hours = (a.machine_setup + quantity * a.machine_unit * a.factor) / 60;
      return { ...a, quantity, labour_hours, machine_hours,
        labour_cost: Number((labour_hours * 24).toFixed(2)),
        machine_cost: Number((machine_hours * 12).toFixed(2)) };
    }),
  ];
  const labour = activities.reduce((sum, a) => sum + a.labour_cost, 0);
  const machine = activities.reduce((sum, a) => sum + a.machine_cost, 0);
  const directCosts = [
    { name: "Book covers", quantity: 100, unit_price: 2.5, cost: 250 },
    ...o.extra_costs.map((c) => ({ name: c.name, quantity: 1, unit_price: c.amount, cost: c.amount })),
  ];
  const other = directCosts.reduce((sum, c) => sum + c.cost, 0);
  const base = 10.8 + labour + machine + other;
  return {
    summary: {
      books: o.books,
      distinct_swatches: o.swatches.length,
      physical_swatches: o.books * o.swatches.length,
      per_page: o.per_page,
      pages_per_book: Math.ceil(o.swatches.length / o.per_page),
      total_pages: o.books * Math.ceil(o.swatches.length / o.per_page),
    },
    materials: [
      {
        swatch_ids: ["SW-001"],
        material_id: "MAT-001",
        fabric: "Linen Blend",
        colour: "Ivory",
        quantity: 100,
        net_length: 0.48,
        wastage: 0.048,
        required_length: 0.528,
        supplied: 0,
        purchase: 0.6,
        unit_price: 18,
        cost: 10.8,
      },
    ],
    material_groups: [
      {
        fabric: "Linen Blend",
        variants: 1,
        required_length: 0.528,
        purchase: 0.6,
        cost: 10.8,
      },
    ],
    activities,
    direct_costs: directCosts,
    pricing: {
      material: 10.8,
      labour,
      machine,
      labour_rate: 24,
      machine_rate: 12,
      labour_rounding: 0,
      machine_rounding: 0,
      other,
      base,
      per_book: Number((base / o.books).toFixed(2)),
      margin: o.margin ?? 0.35,
      selling: base / (1 - (o.margin ?? 0.35)),
      shipping: o.shipping,
      quotation: base / (1 - (o.margin ?? 0.35)) + o.shipping,
    },
  };
}
beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, options?: RequestInit) => {
      const path = String(input).split("/").pop();
      const o = options?.body
        ? (JSON.parse(String(options.body)) as Order)
        : null;
      let data: unknown;
      if (path === "materials") data = materials;
      else if (path === "book-formats") data = formats;
      else if (path === "configuration")
        data = { settings: { margin: "0.35" } };
      else if (path === "validate" && o) {
        const errors = [];
        if (o.swatches.length !== o.required_swatches)
          errors.push(
            `Select exactly ${o.required_swatches} distinct swatches`,
          );
        if (o.swatches.some((s) => s.width > 83.33 || s.height > 83.33))
          errors.push("Dimensions exceed grid cell");
        data = {
          valid: errors.length === 0,
          errors,
          warnings: [],
          pages: Math.ceil(o.swatches.length / o.per_page),
          physical_swatches: o.books * o.swatches.length,
        };
      } else if (path === "calculate" && o) {
        calls.push(o);
        data = response(o);
      }
      return { ok: true, json: async () => data };
    }),
  );
});
async function load() {
  render(<App />);
  await screen.findByRole("heading", { name: "Material catalogue" });
}
async function costing() {
  await load();
  fireEvent.click(
    screen.getByRole("button", { name: "Load 20-swatch example" }),
  );
  const button = screen.getByRole("button", { name: /Continue to costing/ });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByRole("table", { name: "Selected material consumption" });
}
describe("Configuration", () => {
  it("shows the database empty message from the backend", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(
      { detail: "Database is empty. Load catalogue and business configuration data to continue." },
      { status: 503 },
    )));
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database is empty. Load catalogue and business configuration data to continue.",
    );
    expect(screen.queryByText("Loading catalogue and business configuration…")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Continue to costing/ })).not.toBeInTheDocument();
  });

  it("shows a server error and stops loading when the catalogue request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Internal Server Error", { status: 500 })));
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("HTTP 500");
    expect(screen.queryByText("Loading catalogue and business configuration…")).not.toBeInTheDocument();
    expect(screen.getByText(/Refresh the page to try again/)).toBeVisible();
  });

  it("renders catalogue and filters materials", async () => {
    await load();
    expect(
      screen.getByRole("button", { name: "Add Linen Blend Ivory" }),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText("Search materials"), {
      target: { value: "Ivory" },
    });
    expect(
      screen.getAllByRole("button", { name: /Add Linen Blend/ }),
    ).toHaveLength(1);
  });
  it("selects, edits dimensions, shows capacity errors and removes swatches", async () => {
    await load();
    fireEvent.click(
      screen.getByRole("button", { name: "Add Linen Blend Ivory" }),
    );
    fireEvent.change(screen.getByLabelText("SW-001 width"), {
      target: { value: "90" },
    });
    await screen.findByText("Dimensions exceed grid cell");
    expect(
      screen.getByRole("button", { name: /Continue to costing/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove SW-001" }));
    expect(screen.queryByLabelText("SW-001 width")).not.toBeInTheDocument();
  });
  it("adds customer supplied fabric with editable shortage purchase options", async () => {
    await load();
    fireEvent.click(
      screen.getByRole("button", { name: /Add customer material/ }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Fabric / reference"), {
      target: { value: "Client fabric" },
    });
    fireEvent.change(within(dialog).getByLabelText("Colour name"), {
      target: { value: "Ochre" },
    });
    fireEvent.change(within(dialog).getByLabelText("Supplied fabric · m"), {
      target: { value: "0.3" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add material swatch" }),
    );
    expect(screen.getByText("Client fabric")).toBeVisible();
    expect(screen.getByLabelText("SW-001 supplied metres")).toHaveValue(0.3);
    fireEvent.click(screen.getByLabelText("Buy shortage"));
    expect(screen.getByLabelText("Price £/m")).toBeVisible();
  });
  it("keeps new swatch identifiers unique after removal", async () => {
    await load();
    const add = screen.getByRole("button", { name: "Add Linen Blend Ivory" });
    fireEvent.click(add);
    fireEvent.click(screen.getByRole("button", { name: "Remove SW-001" }));
    fireEvent.click(add);
    expect(screen.getByLabelText("SW-002 width")).toBeVisible();
  });
});
describe("Configuration to costing integration (mock API)", () => {
  it("passes configured swatches, shows material details inline and preserves selection on return", async () => {
    await costing();
    expect(calls.at(-1)?.swatches).toHaveLength(20);
    expect(calls.at(-1)?.books).toBe(100);
    const materialTable = screen.getByRole("table", { name: "Selected material consumption" });
    expect(materialTable).toHaveTextContent("MAT-001");
    expect(materialTable).toHaveTextContent("Ivory");
    expect(within(materialTable).getByRole("row", { name: /Total material cost/ })).toHaveTextContent("£10.80");
    fireEvent.click(
      screen.getByRole("button", { name: /Back to configuration/ }),
    );
    expect(screen.getByLabelText("SW-020 width")).toBeInTheDocument();
  });
  it("includes every material in the scrollable table and totals the full list", async () => {
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn(async (input: string, options?: RequestInit) => {
      if (input !== "/api/calculate") return originalFetch(input, options);
      const result = response(JSON.parse(String(options?.body)) as Order);
      const firstMaterial = result.materials[0];
      result.materials = Array.from({ length: 20 }, (_, i) => ({
        ...firstMaterial,
        swatch_ids: [`SW-${String(i + 1).padStart(3, "0")}`],
        material_id: `MAT-${String(i + 1).padStart(3, "0")}`,
        colour: `Colour ${i + 1}`,
      }));
      result.materials[19] = {
        ...result.materials[19], material_id: "CUSTOM-SW-020",
        fabric: "Customer fabric", supplied: 1, purchase: 0, unit_price: null, cost: 0,
      };
      result.pricing.material = 205.2;
      return { ok: true, json: async () => result };
    }));

    await costing();
    const materialTable = screen.getByRole("table", { name: "Selected material consumption" });
    expect(within(materialTable).getAllByRole("row")).toHaveLength(22);
    const lastMaterial = within(materialTable).getByRole("row", { name: /CUSTOM-SW-020/ });
    expect(lastMaterial).toHaveTextContent("Customer fabric");
    expect(lastMaterial).toHaveTextContent("1.000");
    expect(lastMaterial).toHaveTextContent("£0.00");
    expect(lastMaterial).toHaveTextContent("—");
    expect(within(materialTable).getByRole("row", { name: /Total material cost/ })).toHaveTextContent("£205.20");
  });
  it("shows labour and machine calculations after total production time without cost columns", async () => {
    await costing();
    const production = screen.getByRole("table", { name: "Production time and costs" });
    expect(within(production).queryByRole("columnheader", { name: "Labour cost" })).not.toBeInTheDocument();
    expect(within(production).queryByRole("columnheader", { name: "Machine cost" })).not.toBeInTheDocument();
    const totals = within(production).getByRole("row", { name: /Total production time and cost/ });
    const labour = within(production).getByRole("row", { name: /Labour cost/ });
    const machine = within(production).getByRole("row", { name: /Machine cost/ });
    expect(labour).toHaveTextContent("Standard labour rate: £24.00 / hour");
    expect(labour).toHaveTextContent("4.166667 hours × £24.00 / hour =");
    expect(labour).toHaveTextContent("£100.00");
    expect(machine).toHaveTextContent("Assumed machine rate: £12.00 / hour");
    expect(machine).toHaveTextContent("0.833333 hours × £12.00 / hour =");
    expect(machine).toHaveTextContent("£10.00");
    const footerRows = within(production).getAllByRole("row").slice(-3);
    expect(footerRows).toEqual([totals, labour, machine]);
  });
  it.each([
    { scenario: "missing rates", labour: undefined, machine: undefined, expectedLabour: "£24.00", expectedMachine: "£12.00" },
    { scenario: "configured rates", labour: 30, machine: 18, expectedLabour: "£30.00", expectedMachine: "£18.00" },
    { scenario: "zero rates", labour: 0, machine: 0, expectedLabour: "£0.00", expectedMachine: "£0.00" },
  ])("shows the appropriate rates and assumptions with $scenario", async (rates) => {
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn(async (input: string, options?: RequestInit) => {
      if (input !== "/api/calculate") return originalFetch(input, options);
      const result = response(JSON.parse(String(options?.body)) as Order);
      if (rates.labour === undefined) delete result.pricing.labour_rate;
      else result.pricing.labour_rate = rates.labour;
      if (rates.machine === undefined) delete result.pricing.machine_rate;
      else result.pricing.machine_rate = rates.machine;
      return { ok: true, json: async () => result };
    }));

    await costing();
    const production = screen.getByRole("table", { name: "Production time and costs" });
    expect(within(production).getByRole("row", { name: /Labour cost/ }))
      .toHaveTextContent(`Standard labour rate: ${rates.expectedLabour} / hour`);
    expect(within(production).getByRole("row", { name: /Machine cost/ }))
      .toHaveTextContent(`Assumed machine rate: ${rates.expectedMachine} / hour`);
    const assumptions = screen.getByRole("note", { name: "Cost assumptions" });
    expect(assumptions).toHaveTextContent(`Labour rate: ${rates.expectedLabour} / hour`);
    expect(assumptions).toHaveTextContent(`Machine rate: ${rates.expectedMachine} / hour`);
    expect(assumptions).toHaveTextContent("Material waste: 10%");
    expect(assumptions).toHaveTextContent("manager portal, which has not yet been built");
  });
  it("uses aggregate pricing totals for the labour and machine calculations", async () => {
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn(async (input: string, options?: RequestInit) => {
      if (input !== "/api/calculate") return originalFetch(input, options);
      const result = response(JSON.parse(String(options?.body)) as Order);
      result.activities.push(...Array.from({ length: 2 }, (_, i) => ({
        id: `rounding-${i}`, name: `Inspection ${i}`, basis: "order", quantity: 1,
        labour_setup: 0.015, machine_setup: 0.03, labour_unit: 0, machine_unit: 0,
        factor: 1, labour_hours: 0.00025, machine_hours: 0.0005,
        labour_cost: 0.01, machine_cost: 0.01,
      })));
      Object.assign(result.pricing, { labour: 100.01, machine: 10.01,
        labour_rounding: -0.01, machine_rounding: -0.01 });
      return { ok: true, json: async () => result };
    }));
    await costing();
    const production = screen.getByRole("table", { name: "Production time and costs" });
    expect(within(production).getByRole("row", { name: /Labour cost/ })).toHaveTextContent("£100.01");
    expect(within(production).getByRole("row", { name: /Machine cost/ })).toHaveTextContent("£10.01");
  });
  it("adds an operation, edits it and removes it", async () => {
    await costing();
    fireEvent.click(screen.getByRole("button", { name: /Add activity/ }));
    fireEvent.change(screen.getByLabelText("Activity name"), {
      target: { value: "Inspection" },
    });
    fireEvent.change(screen.getByLabelText("Labour / unit · min"), {
      target: { value: "12" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save activity" }));
    await screen.findByRole("button", { name: "Edit Inspection" });
    expect(calls.at(-1)?.activities[0].labour_unit).toBe(12);
    expect(within(screen.getByRole("table", { name: "Production time and costs" }))
      .getByRole("row", { name: /Labour cost/ })).toHaveTextContent("£104.80");
    fireEvent.click(screen.getByRole("button", { name: "Edit Inspection" }));
    fireEvent.change(screen.getByLabelText("Labour setup · min"), {
      target: { value: "6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save activity" }));
    await waitFor(() =>
      expect(calls.at(-1)?.activities[0].labour_setup).toBe(6),
    );
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Production time and costs" }))
      .getByRole("row", { name: /Labour cost/ })).toHaveTextContent("£107.20"));
    fireEvent.click(screen.getByRole("button", { name: "Remove Inspection" }));
    await waitFor(() => expect(calls.at(-1)?.activities[0].removed).toBe(true));
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Production time and costs" }))
      .getByRole("row", { name: /Labour cost/ })).toHaveTextContent("£100.00"));
  });
  it("changes margin and shipping and displays recalculated API values", async () => {
    await costing();
    fireEvent.change(screen.getByLabelText("Gross profit margin"), {
      target: { value: "25" },
    });
    fireEvent.change(screen.getByLabelText("Shipping charge"), {
      target: { value: "25" },
    });
    await waitFor(() =>
      expect(screen.getByTestId("quotation")).toHaveTextContent("£519.40"),
    );
    expect(calls.at(-1)?.margin).toBe(0.25);
    expect(calls.at(-1)?.shipping).toBe(25);
  });
  it("updates the direct-cost total when charges are added and removed", async () => {
    await costing();
    fireEvent.click(screen.getByRole("button", { name: /Add cost/ }));
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Artwork" },
    });
    fireEvent.change(screen.getByLabelText("Amount · £"), {
      target: { value: "30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add direct cost" }));
    await waitFor(() =>
      expect(calls.at(-1)?.extra_costs).toEqual([
        { name: "Artwork", amount: 30 },
      ]),
    );
    const directCosts = screen.getByRole("table", { name: "Other direct costs" });
    await waitFor(() => expect(within(directCosts).getByRole("row", { name: /Total direct costs/ }))
      .toHaveTextContent("£280.00"));
    fireEvent.click(within(directCosts).getByRole("button", { name: "Remove cost Artwork" }));
    await waitFor(() => expect(within(directCosts).getByRole("row", { name: /Total direct costs/ }))
      .toHaveTextContent("£250.00"));
  });
});
