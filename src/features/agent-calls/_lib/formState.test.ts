import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyForm,
  formAfterDetail,
  formForLead,
  formFromDetail,
  type FormSlot,
} from "./formState.ts";
import { followUpToSubmit, notesToSubmit } from "./outcomePayload.ts";
import type { LeadDetailResponse } from "./apiTypes.ts";

const detail = (
  leadId: string,
  followUpDate: string | null,
  historyNotes: string | null = null,
): LeadDetailResponse => ({
  ok: true,
  lead: {
    id: leadId,
    leadIdExternal: `ext-${leadId}`,
    fullName: "Test Lead",
    phone: "555-0100",
    phoneExtension: null,
    email: "",
    role: "",
    timezone: "EST",
    contactType: "General",
    otherContacts: null,
    notWorkAnymore: false,
    companyId: "company-1",
    counterB: 0,
    counterF: 0,
    counterFixes: 0,
  },
  company: null,
  brandState: {
    brandId: "brand-1",
    brandCode: "svg",
    leadType: "General",
    lastCalledDate: "2026-11-01",
    followUpDate,
    nextFollowUpDate: null,
    dateBecameHot: null,
    dateBecameIgnore: null,
    callResultCode: null,
    toBeCalledByUserId: null,
    lastFixedDate: null,
  },
  peerBrandStates: [],
  history: historyNotes
    ? [
        {
          id: "h1",
          calledAt: "2026-11-01T10:00:00Z",
          resultCode: "Called",
          notes: historyNotes,
          agentName: "Agent",
          durationSeconds: null,
          source: "manual",
          mightyCallId: null,
          phoneDialled: null,
        },
      ]
    : [],
  relatedContacts: [],
});

const slot = (leadId: string, notes: string, callBackDate: string): FormSlot => ({
  leadId,
  values: { ...emptyForm(), email: "a@b.c", notes, callBackDate },
});

test("the Call Notes box starts empty even when history has notes", () => {
  const form = formFromDetail(detail("lead-a", "2026-12-20", "Called about pricing"));
  assert.equal(form.notes, "");
});

test("the call back date starts from this lead's stored date", () => {
  const form = formFromDetail(detail("lead-a", "2026-12-20"));
  assert.equal(form.callBackDate, "2026-12-20");
});

test("a form belonging to another lead is ignored on screen", () => {
  const previous = slot("lead-a", "Note typed for lead A", "2026-12-20");
  const form = formForLead(previous, "lead-b");
  assert.deepEqual(form, emptyForm());
});

test("the previous lead's form does not show for a lead with no slot yet", () => {
  const previous = slot("lead-a", "Note typed for lead A", "2026-12-20");
  assert.deepEqual(formForLead(previous, undefined), emptyForm());
});

test("a fast outcome click on the next lead sends no note and no carried date", () => {
  const previous = slot("lead-a", "Note typed for lead A", "2026-12-20");
  const nextLead = detail("lead-b", "2027-01-15");
  const form = formForLead(previous, nextLead.lead.id);
  const submittedNotes = notesToSubmit(form.notes);
  const submittedDate = followUpToSubmit(
    form.callBackDate,
    nextLead.brandState.followUpDate,
  );
  assert.equal(submittedNotes, undefined);
  assert.equal(submittedDate, undefined);
});

test("the form for the same lead keeps what the agent typed", () => {
  const current = slot("lead-a", "Draft note", "2026-12-20");
  assert.deepEqual(formForLead(current, "lead-a"), current.values);
});

test("a slow detail load keeps a note typed for this lead", () => {
  const typedWhileLoading = slot("lead-b", "Typed while loading", "");
  const stored = formAfterDetail(typedWhileLoading, detail("lead-b", null));
  assert.equal(stored.leadId, "lead-b");
  assert.equal(stored.values.notes, "Typed while loading");
});

test("a detail load never revives another lead's note or date", () => {
  const previous = slot("lead-a", "Old note for lead A", "2026-12-20");
  const stored = formAfterDetail(previous, detail("lead-b", "2027-01-15"));
  assert.equal(stored.leadId, "lead-b");
  assert.equal(stored.values.notes, "");
  assert.equal(stored.values.callBackDate, "2027-01-15");
});

test("a detail load clears historical notes out of the box", () => {
  const stored = formAfterDetail(null, detail("lead-a", null, "Historical note"));
  assert.equal(stored.values.notes, "");
});
