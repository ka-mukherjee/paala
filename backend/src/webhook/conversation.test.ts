// node --test conversation.test.ts   (Node 23.6+ runs TypeScript directly)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TEXT, cellId, converse, farmerIdFor, normalise, parseSowing, yesNo,
  type Effect, type Farmer, type Field,
} from "./conversation.ts";

const PHONE = "919876543210";
const NOW = new Date("2026-12-19T09:00:00Z"); // 2:30 PM IST
const text = (t: string) => ({ text: t, location: null });
const pin = (latitude: number, longitude: number) => ({ text: null, location: { latitude, longitude } });
const savedFarmer = (effects: Effect[]) =>
  (effects.find((e) => e.kind === "saveFarmer") as { farmer: Farmer } | undefined)?.farmer;

test("full onboarding creates one field with the farmer's answers", () => {
  let farmer: Farmer | null = null;
  let field: Field | undefined;
  for (const msg of [text("hi"), pin(29.58, 74.32), text("1"), text("60"), text("१")]) {
    const out = converse(farmer, PHONE, msg, NOW);
    farmer = savedFarmer(out.effects) ?? farmer;
    field = (out.effects.find((e) => e.kind === "createField") as { field: Field } | undefined)?.field ?? field;
  }
  assert.equal(farmer?.onboarding, "done");
  assert.equal(farmer?.farmerId, farmerIdFor(PHONE));
  assert.ok(farmer?.consentAt);
  assert.deepEqual(
    { crop: field?.crop, sowingDate: field?.sowingDate, canIrrigate: field?.canIrrigate, cellId: field?.cellId,
      costRatio: field?.costRatio },
    { crop: "mustard", sowingDate: "2026-10-20", canIrrigate: true, cellId: "29.50_74.25", costRatio: 0.3 },
  );
});

test("a farmer id never contains the phone number", () => {
  assert.ok(!farmerIdFor(PHONE).includes("9876543210"));
  assert.equal(farmerIdFor(PHONE), farmerIdFor(PHONE));
});

test("wrong input repeats the question instead of moving on", () => {
  const farmer: Farmer = { farmerId: "wa-x", phone: PHONE, language: "hi", channel: "whatsapp", onboarding: "location" };
  assert.equal(converse(farmer, PHONE, text("mera khet"), NOW).reply, TEXT.askLocation);
  assert.equal(converse(farmer, PHONE, pin(51.5, -0.1), NOW).reply, TEXT.outsideIndia);
  const crop = { ...farmer, onboarding: "crop" as const, draft: { lat: 29, lon: 74 } };
  assert.equal(converse(crop, PHONE, text("7"), NOW).reply, TEXT.askCrop);
  assert.equal(converse(crop, PHONE, text("सरसों"), NOW).reply, TEXT.askSowing);
});

test("a reply after an alert is recorded on that night's decision", () => {
  const farmer: Farmer = {
    farmerId: "wa-x", phone: PHONE, language: "hi", channel: "whatsapp", onboarding: "done",
    awaiting: { kind: "alert", fieldId: "f_1", nightDate: "2026-12-19", askedAt: "2026-12-19T09:00:05Z" },
  };
  const out = converse(farmer, PHONE, text("हाँ"), new Date("2026-12-19T12:00:00Z"));
  assert.equal(out.reply, TEXT.alertDone);
  assert.deepEqual(out.effects[0], { kind: "recordAnswer", fieldId: "f_1", nightDate: "2026-12-19", attribute: "reply", value: "1" });
  assert.equal(savedFarmer(out.effects)?.awaiting, undefined);
});

test("a morning answer becomes a frost label; a stale one is ignored", () => {
  const farmer: Farmer = {
    farmerId: "wa-x", phone: PHONE, language: "hi", channel: "whatsapp", onboarding: "done",
    awaiting: { kind: "morning", fieldId: "f_1", nightDate: "2026-12-18", askedAt: "2026-12-19T02:00:00Z" },
  };
  const out = converse(farmer, PHONE, text("2"), new Date("2026-12-19T03:00:00Z"));
  assert.deepEqual(out.effects[0], { kind: "recordAnswer", fieldId: "f_1", nightDate: "2026-12-18", attribute: "morningFrost", value: false });
  const stale = converse(farmer, PHONE, text("2"), new Date("2026-12-20T03:00:00Z"));
  assert.equal(stale.reply, TEXT.help);
  assert.deepEqual(stale.effects, []);
});

test("STOP opts out and START opts back in", () => {
  const farmer: Farmer = { farmerId: "wa-x", phone: PHONE, language: "hi", channel: "whatsapp", onboarding: "done" };
  const stopped = savedFarmer(converse(farmer, PHONE, text("STOP"), NOW).effects);
  assert.equal(stopped?.optedOut, true);
  assert.equal(savedFarmer(converse(stopped!, PHONE, text("start"), NOW).effects)?.optedOut, false);
});

test("helpers", () => {
  assert.equal(normalise("  ४५ "), "45");
  assert.equal(yesNo("नहीं"), "2");
  assert.equal(yesNo("maybe"), null);
  assert.equal(parseSowing("45", NOW), "2026-11-04");
  assert.equal(parseSowing("25/10", NOW), "2026-10-25");
  assert.equal(parseSowing("25/10", new Date("2027-01-10T06:00:00Z")), "2026-10-25");
  assert.equal(parseSowing("500", NOW), null);
  assert.equal(cellId(28.13, 73.37), "28.25_73.25");
});
