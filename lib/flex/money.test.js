import assert from "node:assert/strict";
import test from "node:test";
import { FlexMoneyError, ghsToPesewas, pesewasToGhs, sumPesewas } from "./money.js";

test("converts cedis to integer pesewas", () => {
  assert.equal(ghsToPesewas(100000), 10_000_000);
  assert.equal(ghsToPesewas(40), 4000);
  assert.equal(ghsToPesewas("19.99"), 1999);
  assert.equal(pesewasToGhs(10_000_000), 100000);
});

test("rejects amounts that are not finite", () => {
  assert.throws(() => ghsToPesewas("not-money"), FlexMoneyError);
  assert.throws(() => ghsToPesewas(Number.NaN), FlexMoneyError);
});

test("sums only integer pesewas", () => {
  assert.equal(sumPesewas([4_000_000, 2_000_000, 2_000_000, 2_000_000]), 10_000_000);
  assert.throws(() => sumPesewas([10.5]), FlexMoneyError);
});
