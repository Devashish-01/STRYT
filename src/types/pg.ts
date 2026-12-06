import type { PaymentMethod } from "./console";

export type PgResidentStatus = "ACTIVE" | "NOTICE" | "MOVED_OUT";
export type PgLinkStatus = "UNLINKED" | "INVITED" | "LINKED" | "DECLINED";
export type PgRentDueStatus = "UNPAID" | "PENDING_CONFIRM" | "PAID" | "WAIVED";
export type PgTicketCategory = "MAINTENANCE" | "CLEANING" | "WIFI" | "FOOD" | "OTHER";
export type PgTicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface PgResident {
  id: string;
  businessId: string;
  catalogItemId?: string | null;
  userId?: string | null;
  residentName: string;
  residentPhone: string;
  roomLabel: string;
  bedLabel?: string | null;
  monthlyRent: number;
  depositAmount: number;
  dueDay: number;
  moveInDate: string;
  moveOutDate?: string | null;
  inviteCode?: string | null;
  linkStatus: PgLinkStatus;
  status: PgResidentStatus;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PgRentDue {
  id: string;
  residentId: string;
  businessId: string;
  billingMonth: string;
  title: string;
  amount: number;
  dueDate: string;
  status: PgRentDueStatus;
  paymentMethod?: PaymentMethod | null;
  reference?: string | null;
  claimedByUserId?: string | null;
  claimedAt?: string | null;
  confirmedByUserId?: string | null;
  confirmedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  residentName?: string;
  roomLabel?: string;
  bedLabel?: string | null;
}

export interface PgTicket {
  id: string;
  businessId: string;
  residentId: string;
  createdByUserId: string;
  category: PgTicketCategory;
  title: string;
  description?: string | null;
  status: PgTicketStatus;
  resolutionNote?: string | null;
  createdAt: string;
  updatedAt: string;
  residentName?: string;
  roomLabel?: string;
}

export interface MyPgStay {
  residentId: string;
  businessId: string;
  businessName: string;
  businessAvatar?: string | null;
  businessArea?: string | null;
  businessCity?: string | null;
  businessPhone?: string | null;
  businessUpiId?: string | null;
  businessUpiQrPath?: string | null;
  roomLabel: string;
  bedLabel?: string | null;
  monthlyRent: number;
  depositAmount: number;
  dueDay: number;
  moveInDate: string;
  moveOutDate?: string | null;
  linkStatus: PgLinkStatus;
  status: PgResidentStatus;
}

export interface PgPendingInvite {
  residentId: string;
  businessId: string;
  businessName: string;
  businessAvatar?: string | null;
  businessArea?: string | null;
  roomLabel: string;
  bedLabel?: string | null;
  monthlyRent: number;
  depositAmount: number;
  dueDay: number;
  linkStatus: PgLinkStatus;
}
