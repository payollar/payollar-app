import assert from "node:assert/strict";
import test from "node:test";
import {
  FlexStatusError,
  INSTALLMENT_TRANSITIONS,
  PLAN_TRANSITIONS,
  assertTransition,
} from "./status.js";
import { FlexPaymentMethodError, assertFlexPaymentMethod } from "./config.js";
import { DEFAULT_CLIENT_DEPOSIT_BPS, DEFAULT_FLEX_POLICY } from "./policy-defaults.js";

test("draft plan can move to approval and cannot skip to active", () => {
  assert.equal(assertTransition(PLAN_TRANSITIONS, "DRAFT", "PENDING_APPROVAL"), "PENDING_APPROVAL");
  assert.throws(
    () => assertTransition(PLAN_TRANSITIONS, "DRAFT", "ACTIVE"),
    FlexStatusError
  );
});

test("a paid installment cannot be reopened", () => {
  assert.throws(
    () => assertTransition(INSTALLMENT_TRANSITIONS, "PAID", "DUE"),
    FlexStatusError
  );
});

test("Payollar Capital stays unavailable", () => {
  assert.equal(assertFlexPaymentMethod("FLEX"), "FLEX");
  assert.equal(assertFlexPaymentMethod("FULL"), "FULL");
  assert.throws(() => assertFlexPaymentMethod("CAPITAL"), FlexPaymentMethodError);
});

test("default policy matches the starting deposit table", () => {
  assert.equal(DEFAULT_FLEX_POLICY.adminFeeBps, 0);
  assert.equal(DEFAULT_FLEX_POLICY.newClientDepositBps, DEFAULT_CLIENT_DEPOSIT_BPS.NEW);
  assert.equal(DEFAULT_CLIENT_DEPOSIT_BPS.NEW, 5000);
  assert.equal(DEFAULT_CLIENT_DEPOSIT_BPS.VERIFIED, 4000);
  assert.equal(DEFAULT_CLIENT_DEPOSIT_BPS.TRUSTED, 3000);
  assert.equal(DEFAULT_CLIENT_DEPOSIT_BPS.PREMIUM, 2000);
  assert.equal(DEFAULT_CLIENT_DEPOSIT_BPS.ENTERPRISE, null);
  assert.deepEqual(DEFAULT_FLEX_POLICY.allowedFrequencies, ["WEEKLY", "BIWEEKLY", "MONTHLY"]);
  assert.equal(DEFAULT_FLEX_POLICY.mediaDefaults.TV.depositBps, 4000);
  assert.equal(DEFAULT_FLEX_POLICY.mediaDefaults.BILLBOARD.depositBps, 6000);
});
