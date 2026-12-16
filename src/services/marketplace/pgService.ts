import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { throwIfError } from "@/lib/supabasePage";
import { notifyEngagementChanged } from "@/lib/optInSurfaces";
import type {
  MyPgStay,
  PaymentMethod,
  PgPendingInvite,
  PgRentDue,
  PgResident,
  PgResidentStatus,
  PgTicket,
  PgTicketCategory,
  PgTicketStatus,
} from "@/types";

function mapResident(r: Record<string, any>): PgResident {
  return {
    id: r.id,
    businessId: r.business_id,
    catalogItemId: r.catalog_item_id ?? null,
    userId: r.user_id ?? null,
    residentName: r.resident_name,
    residentPhone: r.resident_phone,
    roomLabel: r.room_label,
    bedLabel: r.bed_label ?? null,
    monthlyRent: Number(r.monthly_rent ?? 0),
    depositAmount: Number(r.deposit_amount ?? 0),
    dueDay: Number(r.due_day ?? 5),
    moveInDate: r.move_in_date,
    moveOutDate: r.move_out_date ?? null,
    inviteCode: r.invite_code ?? null,
    linkStatus: r.link_status,
    status: r.status,
    notes: r.notes ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapDue(r: Record<string, any>): PgRentDue {
  const res = r.pg_residents as Record<string, any> | null | undefined;
  return {
    id: r.id,
    residentId: r.resident_id,
    businessId: r.business_id,
    billingMonth: r.billing_month,
    title: r.title,
    amount: Number(r.amount ?? 0),
    dueDate: r.due_date,
    status: r.status,
    paymentMethod: (r.payment_method as PaymentMethod | null) ?? null,
    reference: r.reference ?? null,
    claimedByUserId: r.claimed_by_user_id ?? null,
    claimedAt: r.claimed_at ?? null,
    confirmedByUserId: r.confirmed_by_user_id ?? null,
    confirmedAt: r.confirmed_at ?? null,
    rejectionReason: r.rejection_reason ?? null,
    createdAt: r.created_at,
    residentName: res?.resident_name ?? undefined,
    roomLabel: res?.room_label ?? undefined,
    bedLabel: res?.bed_label ?? null,
  };
}

function mapTicket(r: Record<string, any>): PgTicket {
  const res = r.pg_residents as Record<string, any> | null | undefined;
  return {
    id: r.id,
    businessId: r.business_id,
    residentId: r.resident_id,
    createdByUserId: r.created_by_user_id,
    category: r.category,
    title: r.title,
    description: r.description ?? null,
    status: r.status,
    resolutionNote: r.resolution_note ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    residentName: res?.resident_name ?? undefined,
    roomLabel: res?.room_label ?? undefined,
  };
}

export function currentBillingMonth(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export const pgService = {
  async listResidents(businessId: string): Promise<PgResident[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("pg_residents")
      .select("*")
      .eq("business_id", businessId)
      .order("room_label", { ascending: true })
      .order("created_at", { ascending: true });
    throwIfError(error);
    return (data ?? []).map(mapResident);
  },

  async listRentDues(businessId: string, billingMonth?: string): Promise<PgRentDue[]> {
    const sb = getSupabase();
    let q = sb
      .from("pg_rent_dues")
      .select("*, pg_residents(resident_name, room_label, bed_label)")
      .eq("business_id", businessId)
      .order("billing_month", { ascending: false })
      .order("created_at", { ascending: false });
    if (billingMonth) q = q.eq("billing_month", billingMonth);
    const { data, error } = await q;
    throwIfError(error);
    return (data ?? []).map(mapDue);
  },

  async listTickets(businessId: string): Promise<PgTicket[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("pg_tickets")
      .select("*, pg_residents(resident_name, room_label)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return (data ?? []).map(mapTicket);
  },

  async upsertResident(input: {
    businessId: string;
    residentId?: string;
    residentName: string;
    residentPhone: string;
    roomLabel: string;
    bedLabel?: string;
    monthlyRent: number;
    depositAmount?: number;
    dueDay?: number;
    moveInDate?: string;
    catalogItemId?: string;
    notes?: string;
    inviteAlias?: string;
  }): Promise<PgResident> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_upsert_resident", {
      p_business_id: input.businessId,
      p_resident_id: input.residentId ?? undefined,
      p_resident_name: input.residentName,
      p_resident_phone: input.residentPhone,
      p_room_label: input.roomLabel,
      p_bed_label: input.bedLabel || undefined,
      p_monthly_rent: Math.round(input.monthlyRent),
      p_deposit_amount: Math.round(input.depositAmount ?? 0),
      p_due_day: Math.min(28, Math.max(1, Math.round(input.dueDay ?? 5))),
      p_move_in_date: input.moveInDate || undefined,
      p_catalog_item_id: input.catalogItemId || undefined,
      p_notes: input.notes || undefined,
      p_invite_alias: input.inviteAlias || undefined,
    });
    throwIfError(error);
    return mapResident(data as Record<string, any>);
  },

  async updateResidentStatus(residentId: string, status: PgResidentStatus, moveOutDate?: string): Promise<PgResident> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_update_resident_status", {
      p_resident_id: residentId,
      p_status: status,
      p_move_out_date: moveOutDate || undefined,
    });
    throwIfError(error);
    return mapResident(data as Record<string, any>);
  },

  async generateMonthlyRent(businessId: string, billingMonth: string, title = "Monthly Rent"): Promise<{ generatedCount: number; billingMonth: string }> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_generate_monthly_rent", {
      p_business_id: businessId,
      p_billing_month: billingMonth,
      p_title: title,
    });
    throwIfError(error);
    const out = (data as Record<string, any>) ?? {};
    return {
      generatedCount: Number(out.generatedCount ?? 0),
      billingMonth: String(out.billingMonth ?? billingMonth),
    };
  },

  async createRentDue(input: {
    residentId: string;
    billingMonth: string;
    title: string;
    amount: number;
    dueDate?: string;
  }): Promise<PgRentDue> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_create_rent_due", {
      p_resident_id: input.residentId,
      p_billing_month: input.billingMonth,
      p_title: input.title,
      p_amount: Math.round(input.amount),
      p_due_date: input.dueDate || undefined,
    });
    throwIfError(error);
    return mapDue(data as Record<string, any>);
  },

  async decideRentPayment(
    dueId: string,
    action: "CONFIRM" | "REJECT" | "MARK_CASH_PAID" | "MARK_UPI_PAID" | "WAIVE",
    reason?: string
  ): Promise<PgRentDue> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_decide_rent_payment", {
      p_due_id: dueId,
      p_action: action,
      p_reason: reason || undefined,
    });
    throwIfError(error);
    return mapDue(data as Record<string, any>);
  },

  async updateTicketStatus(ticketId: string, status: PgTicketStatus, resolutionNote?: string): Promise<PgTicket> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_update_ticket_status", {
      p_ticket_id: ticketId,
      p_status: status,
      p_resolution_note: resolutionNote || undefined,
    });
    throwIfError(error);
    return mapTicket(data as Record<string, any>);
  },

  async myStays(): Promise<MyPgStay[]> {
    const uid = await currentUserId();
    if (!uid) return [];
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_my_stays");
    if (error) return [];
    return (data ?? []).map((r: any) => ({
      residentId: r.resident_id,
      businessId: r.business_id,
      businessName: r.business_name,
      businessAvatar: r.business_avatar ?? null,
      businessArea: r.business_area ?? null,
      businessCity: r.business_city ?? null,
      businessPhone: r.business_phone ?? null,
      businessUpiId: r.business_upi_id ?? null,
      businessUpiQrPath: r.business_upi_qr_path ?? null,
      roomLabel: r.room_label,
      bedLabel: r.bed_label ?? null,
      monthlyRent: Number(r.monthly_rent ?? 0),
      depositAmount: Number(r.deposit_amount ?? 0),
      dueDay: Number(r.due_day ?? 5),
      moveInDate: r.move_in_date,
      moveOutDate: r.move_out_date ?? null,
      linkStatus: r.link_status,
      status: r.status,
    }));
  },

  async myPendingInvites(): Promise<PgPendingInvite[]> {
    const uid = await currentUserId();
    if (!uid) return [];
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_my_pending_invites");
    if (error) return [];
    return (data ?? []).map((r: any) => ({
      residentId: r.resident_id,
      businessId: r.business_id,
      businessName: r.business_name,
      businessAvatar: r.business_avatar ?? null,
      businessArea: r.business_area ?? null,
      roomLabel: r.room_label,
      bedLabel: r.bed_label ?? null,
      monthlyRent: Number(r.monthly_rent ?? 0),
      depositAmount: Number(r.deposit_amount ?? 0),
      dueDay: Number(r.due_day ?? 5),
      linkStatus: r.link_status,
    }));
  },

  async acceptInvite(opts: { residentId?: string; inviteCode?: string }): Promise<PgResident> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_accept_stay_invite", {
      p_resident_id: opts.residentId ?? undefined,
      p_invite_code: opts.inviteCode?.trim().toUpperCase() || undefined,
    });
    throwIfError(error);
    // A wrong code comes back as an empty row, so the server can keep its count of failed guesses.
    if (!(data as { id?: string } | null)?.id) throw new Error("Invalid or expired PG join code");
    notifyEngagementChanged();
    return mapResident(data as Record<string, any>);
  },

  async declineInvite(residentId: string): Promise<void> {
    const sb = getSupabase();
    const { error } = await sb.rpc("pg_decline_stay_invite", { p_resident_id: residentId });
    throwIfError(error);
  },

  async myDues(residentId: string): Promise<PgRentDue[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("pg_rent_dues")
      .select("*")
      .eq("resident_id", residentId)
      .order("billing_month", { ascending: false })
      .order("created_at", { ascending: false });
    throwIfError(error);
    return (data ?? []).map(mapDue);
  },

  async myTickets(residentId: string): Promise<PgTicket[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("pg_tickets")
      .select("*")
      .eq("resident_id", residentId)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return (data ?? []).map(mapTicket);
  },

  async claimRentPayment(dueId: string, method: PaymentMethod, reference?: string | null): Promise<PgRentDue> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_claim_rent_payment", {
      p_due_id: dueId,
      p_method: method,
      p_reference: reference ?? undefined,
    });
    throwIfError(error);
    return mapDue(data as Record<string, any>);
  },

  async createTicket(residentId: string, category: PgTicketCategory, title: string, description?: string): Promise<PgTicket> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("pg_create_ticket", {
      p_resident_id: residentId,
      p_category: category,
      p_title: title,
      p_description: description || undefined,
    });
    throwIfError(error);
    return mapTicket(data as Record<string, any>);
  },
};
