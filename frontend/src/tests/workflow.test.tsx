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
    activities: [
      {
        id: "labelling",
        name: "Labelling",
        basis: "swatch",
        labour_setup: 5,
        machine_setup: 0,
        labour_unit: 0.03,
        machine_unit: 0,
        factor: 1,
        quantity: 100,
        reason: "Standard operation",
        labour_hours: 0.133,
        machine_hours: 0,
      },
      ...o.activities.filter((a) => !a.removed),
    ],
    direct_costs: [
      { name: "Book covers", quantity: 100, unit_price: 2.5, cost: 250 },
    ],
    pricing: {
      material: 10.8,
      labour: 100,
      machine: 10,
      other: 250,
      base: 370.8,
      per_book: 3.71,
      margin: o.margin ?? 0.35,
      selling: 370.8 / (1 - (o.margin ?? 0.35)),
      shipping: o.shipping,
      quotation: 370.8 / (1 - (o.margin ?? 0.35)) + o.shipping,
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
  await screen.findByRole("button", { name: /View all swatches/ });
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
  it("passes configured swatches, opens details and preserves selection on return", async () => {
    await costing();
    expect(calls.at(-1)?.swatches).toHaveLength(20);
    expect(calls.at(-1)?.books).toBe(100);
    fireEvent.click(screen.getByRole("button", { name: /View all swatches/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("MAT-001");
    fireEvent.click(
      screen.getByRole("button", { name: "Close material details" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Back to configuration/ }),
    );
    expect(screen.getByLabelText("SW-020 width")).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("button", { name: "Edit Inspection" }));
    fireEvent.change(screen.getByLabelText("Labour setup · min"), {
      target: { value: "6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save activity" }));
    await waitFor(() =>
      expect(calls.at(-1)?.activities[0].labour_setup).toBe(6),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove Inspection" }));
    await waitFor(() => expect(calls.at(-1)?.activities[0].removed).toBe(true));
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
  it("sends additional direct costs to the API", async () => {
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
  });
});
