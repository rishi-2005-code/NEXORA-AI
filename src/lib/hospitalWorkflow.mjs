export const HOSPITAL_ENCOUNTER_TYPES = Object.freeze(["outpatient", "inpatient", "emergency"]);
export const HOSPITAL_ENCOUNTER_STATUSES = Object.freeze(["scheduled", "checked_in", "waiting", "in_consultation", "completed", "cancelled"]);
export const ADMISSION_STATUSES = Object.freeze(["admitted", "transferred", "discharged", "cancelled"]);
export const BED_STATUSES = Object.freeze(["available", "occupied", "cleaning", "out_of_service"]);

const toMoney = (value, label) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1000000000) throw new Error(label + " must be a valid non-negative amount.");
  return Math.round((number + Number.EPSILON) * 100) / 100;
};

export function calculateInvoiceTotals(lines, options = {}) {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 50) {
    throw new Error("An invoice must contain between 1 and 50 line items.");
  }
  const items = lines.map((line, index) => {
    const description = typeof line?.description === "string" ? line.description.trim().slice(0, 160) : "";
    if (!description) throw new Error("Invoice line " + (index + 1) + " requires a description.");
    const quantity = Number(line.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      throw new Error("Invoice line " + (index + 1) + " requires a whole-number quantity between 1 and 100000.");
    }
    const unitPrice = toMoney(line.unit_price, "Unit price");
    const lineTotal = Math.round((quantity * unitPrice + Number.EPSILON) * 100) / 100;
    if (lineTotal > 1000000000) throw new Error("Invoice line total exceeds the supported amount.");
    return { description, quantity, unit_price: unitPrice, line_total: lineTotal, service_code: typeof line.service_code === "string" ? line.service_code.trim().slice(0, 80) : "" };
  });
  const subtotal = Math.round((items.reduce((sum, item) => sum + item.line_total, 0) + Number.EPSILON) * 100) / 100;
  const discount = toMoney(options.discount_amount ?? 0, "Discount");
  const taxRate = Number(options.tax_rate ?? 0);
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw new Error("Tax rate must be between 0 and 100 percent.");
  if (discount > subtotal) throw new Error("Discount cannot exceed the invoice subtotal.");
  const taxable = Math.round((subtotal - discount + Number.EPSILON) * 100) / 100;
  const tax = Math.round((taxable * taxRate / 100 + Number.EPSILON) * 100) / 100;
  const total = Math.round((taxable + tax + Number.EPSILON) * 100) / 100;
  return { items, subtotal, discount_amount: discount, tax_rate: taxRate, tax_amount: tax, total };
}

export function assertBedCanBeAllocated(bed) {
  if (!bed || bed.status !== "available") throw new Error("The selected bed is not available for admission or transfer.");
  if (bed.current_admission_id) throw new Error("The selected bed already has an active admission.");
  return true;
}

export function assertAdmissionCanBeDischarged(admission) {
  if (!admission || !["admitted", "transferred"].includes(admission.status)) {
    throw new Error("Only an active admission can be discharged.");
  }
  return true;
}

export function summarizeHospitalOperations(input = {}) {
  const encounters = Array.isArray(input.encounters) ? input.encounters : [];
  const admissions = Array.isArray(input.admissions) ? input.admissions : [];
  const beds = Array.isArray(input.beds) ? input.beds : [];
  const labOrders = Array.isArray(input.lab_orders) ? input.lab_orders : [];
  const radiologyOrders = Array.isArray(input.radiology_orders) ? input.radiology_orders : [];
  const invoices = Array.isArray(input.invoices) ? input.invoices : [];
  const now = Number.isFinite(Date.parse(input.asOf || "")) ? Date.parse(input.asOf) : Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const activeAdmissions = admissions.filter((item) => ["admitted", "transferred"].includes(item.status));
  const totalBeds = beds.filter((item) => item.status !== "out_of_service").length;
  const occupiedBeds = beds.filter((item) => item.status === "occupied").length;
  const pendingLab = labOrders.filter((item) => !["verified", "cancelled"].includes(item.status)).length;
  const pendingRadiology = radiologyOrders.filter((item) => !["reported", "cancelled"].includes(item.status)).length;
  const outstanding = invoices.filter((item) => !["paid", "void"].includes(item.status))
    .reduce((sum, item) => sum + Math.max(0, Number(item.total || 0) - Number(item.amount_paid || 0)), 0);
  return {
    sample_limit: 250,
    encounter_count_loaded: encounters.length,
    todays_encounters: encounters.filter((item) => String(item.encounter_date || item.created_date || "").slice(0, 10) === day).length,
    active_admissions_loaded: activeAdmissions.length,
    beds_loaded: totalBeds,
    occupied_beds_loaded: occupiedBeds,
    bed_occupancy_rate: totalBeds ? Math.round((occupiedBeds / totalBeds) * 1000) / 10 : null,
    pending_lab_orders_loaded: pendingLab,
    pending_radiology_orders_loaded: pendingRadiology,
    outstanding_invoice_balance_loaded: Math.round(outstanding * 100) / 100,
    caveat: "Operational metrics use up to 250 newest records per category. They are a dashboard sample, not a certified whole-hospital census or financial ledger."
  };
}
