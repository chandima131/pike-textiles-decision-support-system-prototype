export type Material = {
  id: string;
  fabric: string;
  colour: string;
  hex: string;
  pattern: string;
  price: string;
  usable_width: string;
  thickness: string;
  wastage: string;
};
export type BookFormat = {
  id: string;
  name: string;
  rows: number;
  columns: number;
  max_pages: number;
  usable_width: number;
  usable_height: number;
  spacing: number;
};
export type Swatch = {
  id: string;
  material_id: string | null;
  fabric: string;
  colour: string;
  hex: string;
  pattern: string;
  usable_width: number;
  thickness: number;
  supplied: number;
  allow_purchase: boolean;
  purchase_price: number | null;
  width: number;
  height: number;
  cutting: string;
  edge: string;
};
export type Activity = {
  id: string;
  name: string;
  basis: string;
  labour_setup: number;
  machine_setup: number;
  labour_unit: number;
  machine_unit: number;
  factor: number;
  removed?: boolean;
  quantity?: number;
  reason?: string;
  labour_hours?: number;
  machine_hours?: number;
};
export type ProductionActivity = Activity & {
  quantity: number;
  labour_hours: number;
  machine_hours: number;
  labour_cost: number;
  machine_cost: number;
};
export type Order = {
  customer: string;
  delivery_date: string;
  books: number;
  format_id: string;
  required_swatches: number;
  per_page: number;
  swatches: Swatch[];
  margin: number | null;
  shipping: number;
  activities: Activity[];
  extra_costs: { name: string; amount: number }[];
};
export type Validation = {
  valid: boolean;
  errors: string[];
  warnings: string[];
  pages: number;
  physical_swatches: number;
};
export type MaterialRow = {
  swatch_ids: string[];
  material_id: string;
  fabric: string;
  colour: string;
  quantity: number;
  net_length: number;
  wastage: number;
  required_length: number;
  supplied: number;
  purchase: number;
  unit_price: number | null;
  cost: number;
};
export type Result = {
  summary: Record<string, number>;
  materials: MaterialRow[];
  material_groups: {
    fabric: string;
    variants: number;
    required_length: number;
    purchase: number;
    cost: number;
  }[];
  activities: ProductionActivity[];
  direct_costs: {
    name: string;
    quantity: number;
    unit_price: number;
    cost: number;
  }[];
  pricing: Record<string, number>;
};
