import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateInvoiceTotals, assertBedCanBeAllocated,
  assertAdmissionCanBeDischarged, summarizeHospitalOperations
} from "../src/lib/hospitalWorkflow.mjs";

test("calculates invoice totals server-side with discount before tax", () => {
  const result = calculateInvoiceTotals([
    { description: "Consultation", quantity: 2, unit_price: 500 },
    { description: "Lab panel", quantity: 1, unit_price: 750.5 }
  ], { discount_amount: 100, tax_rate: 5 });
  assert.equal(result.subtotal, 1750.5);
  assert.equal(result.taxable, undefined);
  assert.equal(result.tax_amount, 82.53);
  assert.equal(result.total, 1733.03);
  assert.throws(() => calculateInvoiceTotals([{ description: "Invalid", quantity: 0, unit_price: 1 }]), /quantity/);
  assert.throws(() => calculateInvoiceTotals([{ description: "Service", quantity: 1, unit_price: 5 }], { discount_amount: 6 }), /Discount/);
});

test("only available unassigned beds can be allocated", () => {
  assert.equal(assertBedCanBeAllocated({ status: "available" }), true);
  assert.throws(() => assertBedCanBeAllocated({ status: "occupied" }), /not available/);
  assert.throws(() => assertBedCanBeAllocated({ status: "available", current_admission_id: "adm-1" }), /already has/);
});

test("only active admissions can be discharged", () => {
  assert.equal(assertAdmissionCanBeDischarged({ status: "admitted" }), true);
  assert.equal(assertAdmissionCanBeDischarged({ status: "transferred" }), true);
  assert.throws(() => assertAdmissionCanBeDischarged({ status: "discharged" }), /active admission/);
});

test("calculates bounded operational sample metrics without claiming complete census", () => {
  const metrics = summarizeHospitalOperations({
    asOf: "2026-12-14T10:00:00.000Z",
    encounters: [{ encounter_date: "2026-12-14" }, { encounter_date: "2026-12-13" }],
    admissions: [{ status: "admitted" }, { status: "discharged" }],
    beds: [{ status: "occupied" }, { status: "available" }, { status: "out_of_service" }],
    lab_orders: [{ status: "ordered" }, { status: "verified" }],
    radiology_orders: [{ status: "draft" }],
    invoices: [{ status: "issued", total: 1200, amount_paid: 200 }]
  });
  assert.equal(metrics.todays_encounters, 1);
  assert.equal(metrics.active_admissions_loaded, 1);
  assert.equal(metrics.bed_occupancy_rate, 50);
  assert.equal(metrics.pending_lab_orders_loaded, 1);
  assert.equal(metrics.pending_radiology_orders_loaded, 1);
  assert.equal(metrics.outstanding_invoice_balance_loaded, 1000);
  assert.match(metrics.caveat, /sample/);
});
