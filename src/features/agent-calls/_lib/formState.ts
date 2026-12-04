// Pure form-state rules for the Calls page. No React or API imports, so these
// can be unit tested directly.
//
// The form is stored together with the lead it belongs to and is only read
// while that lead is on screen. A previous lead's note or call back date can
// never show up, or be submitted, for the lead that is now selected.

import type { CallsFormState } from "@/types";
import type { LeadDetailResponse } from "./apiTypes";

export type FormSlot = {
  leadId: string;
  values: CallsFormState;
};

export function emptyForm(): CallsFormState {
  return {
    email: "",
    notes: "",
    callBackDate: "",
    leadType: "",
    contactType: "",
    notWorkAnymore: false,
  };
}

/**
 * The form for a freshly loaded lead. Notes always start empty: history is
 * shown in the Notes History card, and only text the agent types into Call
 * Notes is submitted with an outcome. The call back date starts as this lead's
 * stored date, so an unchanged date is never resubmitted.
 */
export function formFromDetail(d: LeadDetailResponse): CallsFormState {
  return {
    email: d.lead.email ?? "",
    notes: "",
    callBackDate: d.brandState.followUpDate ?? "",
    leadType: d.brandState.leadType,
    contactType: d.lead.contactType,
    notWorkAnymore: d.lead.notWorkAnymore,
  };
}

/**
 * The form for the lead on screen: the slot's values only while that slot
 * belongs to this lead, an empty form otherwise. Derived at render time, so
 * the box is empty on the first render after a lead change too.
 */
export function formForLead(
  slot: FormSlot | null,
  leadId: string | null | undefined,
): CallsFormState {
  return slot && slot.leadId === leadId ? slot.values : emptyForm();
}

/**
 * The slot to store when a lead's detail arrives. A note the agent typed while
 * this lead's details were loading is kept; text belonging to any other lead
 * is not carried over.
 */
export function formAfterDetail(
  slot: FormSlot | null,
  detail: LeadDetailResponse,
): FormSlot {
  const leadId = detail.lead.id;
  const nextForm = formFromDetail(detail);
  return {
    leadId,
    values: {
      ...nextForm,
      notes: slot && slot.leadId === leadId ? slot.values.notes : "",
    },
  };
}
