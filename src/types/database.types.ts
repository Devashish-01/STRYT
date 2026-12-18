export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      ai_catalog_actions: {
        Row: { id: string; kind: string; owner_id: string; target: string; changes: Json; expires_at: string }
        Insert: { id?: string; kind: string; owner_id: string; target: string; changes: Json; expires_at?: string }
        Update: { id?: string; kind?: string; owner_id?: string; target?: string; changes?: Json; expires_at?: string }
        Relationships: [{ foreignKeyName: "ai_catalog_actions_owner_id_fkey"; columns: ["owner_id"]; isOneToOne: false; referencedRelation: "users"; referencedColumns: ["id"] }]
      }
      account_appeals: {
        Row: {
          admin_note: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          owner_user_id: string
          reason: string
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          owner_user_id: string
          reason: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          owner_user_id?: string
          reason?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_appeals_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      account_suspensions: {
        Row: {
          reason: string
          suspended_at: string
          suspended_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          reason: string
          suspended_at?: string
          suspended_by: string
          user_id: string
        }
        Update: {
          reason?: string
          suspended_at?: string
          suspended_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_suspensions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_actions: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id: string
          target_type: string
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      admin_login_resolve_attempts: {
        Row: {
          fail_count: number
          last_attempt_at: string
          locked_until: string | null
          login_id: string
        }
        ComputedFields: never
        Insert: {
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
          login_id: string
        }
        Update: {
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
          login_id?: string
        }
        Relationships: []
      }
      agreements: {
        Row: {
          agreed_price: number
          created_at: string | null
          dispute_reason: string | null
          id: string
          live_status: string | null
          payment_amount: number | null
          payment_method: string | null
          payment_mode: string | null
          payment_reference: string | null
          payment_status: string
          proposal_id: string | null
          provider_lat: number | null
          provider_lng: number | null
          request_id: string | null
          request_title: string | null
          requester_confirmed: boolean | null
          requester_user_id: string | null
          responder_confirmed: boolean | null
          responder_entity_id: string | null
          responder_type: string | null
          responder_user_id: string | null
          scheduled_for: string | null
          status: Database["public"]["Enums"]["agreement_status"] | null
          terms: string | null
          tracking_token: string | null
        }
        ComputedFields: never
        Insert: {
          agreed_price: number
          created_at?: string | null
          dispute_reason?: string | null
          id?: string
          live_status?: string | null
          payment_amount?: number | null
          payment_method?: string | null
          payment_mode?: string | null
          payment_reference?: string | null
          payment_status?: string
          proposal_id?: string | null
          provider_lat?: number | null
          provider_lng?: number | null
          request_id?: string | null
          request_title?: string | null
          requester_confirmed?: boolean | null
          requester_user_id?: string | null
          responder_confirmed?: boolean | null
          responder_entity_id?: string | null
          responder_type?: string | null
          responder_user_id?: string | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["agreement_status"] | null
          terms?: string | null
          tracking_token?: string | null
        }
        Update: {
          agreed_price?: number
          created_at?: string | null
          dispute_reason?: string | null
          id?: string
          live_status?: string | null
          payment_amount?: number | null
          payment_method?: string | null
          payment_mode?: string | null
          payment_reference?: string | null
          payment_status?: string
          proposal_id?: string | null
          provider_lat?: number | null
          provider_lng?: number | null
          request_id?: string | null
          request_title?: string | null
          requester_confirmed?: boolean | null
          requester_user_id?: string | null
          responder_confirmed?: boolean | null
          responder_entity_id?: string | null
          responder_type?: string | null
          responder_user_id?: string | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["agreement_status"] | null
          terms?: string | null
          tracking_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agreements_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreements_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreements_responder_user_id_fkey"
            columns: ["responder_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreements_tracking_token_fkey"
            columns: ["tracking_token"]
            isOneToOne: false
            referencedRelation: "tracking_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_deliveries: {
        Row: {
          accuracy: number | null
          agent_user_id: string | null
          appointment_id: string
          arrival_notified_at: string | null
          arrived_at: string | null
          batch_id: string | null
          business_id: string
          cancel_note: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          delivered_at: string | null
          handoff_code: string | null
          handoff_verified: boolean
          heading: number | null
          id: string
          lat: number | null
          live_status: string | null
          lng: number | null
          picked_up_at: string | null
          position_at: string | null
          proof_at: string | null
          proof_note: string | null
          proof_photo_url: string | null
          started_at: string | null
          status: string
          stop_order: number | null
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          agent_user_id?: string | null
          appointment_id: string
          arrival_notified_at?: string | null
          arrived_at?: string | null
          batch_id?: string | null
          business_id: string
          cancel_note?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          delivered_at?: string | null
          handoff_code?: string | null
          handoff_verified?: boolean
          heading?: number | null
          id?: string
          lat?: number | null
          live_status?: string | null
          lng?: number | null
          picked_up_at?: string | null
          position_at?: string | null
          proof_at?: string | null
          proof_note?: string | null
          proof_photo_url?: string | null
          started_at?: string | null
          status?: string
          stop_order?: number | null
        }
        Update: {
          accuracy?: number | null
          agent_user_id?: string | null
          appointment_id?: string
          arrival_notified_at?: string | null
          arrived_at?: string | null
          batch_id?: string | null
          business_id?: string
          cancel_note?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          delivered_at?: string | null
          handoff_code?: string | null
          handoff_verified?: boolean
          heading?: number | null
          id?: string
          lat?: number | null
          live_status?: string | null
          lng?: number | null
          picked_up_at?: string | null
          position_at?: string | null
          proof_at?: string | null
          proof_note?: string | null
          proof_photo_url?: string | null
          started_at?: string | null
          status?: string
          stop_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "appointment_deliveries_agent_user_id_fkey"
            columns: ["agent_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_deliveries_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_deliveries_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "customer_unified_activity"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_deliveries_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "delivery_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_deliveries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_items: {
        Row: {
          appointment_id: string
          catalog_item_id: string | null
          created_at: string
          id: string
          item_name: string
          quantity: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          catalog_item_id?: string | null
          created_at?: string
          id?: string
          item_name: string
          quantity: number
          unit_price?: number
        }
        Update: {
          appointment_id?: string
          catalog_item_id?: string | null
          created_at?: string
          id?: string
          item_name?: string
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointment_items_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_items_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "customer_unified_activity"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_payment_quotes: {
        Row: {
          amount: number
          appointment_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          appointment_id: string
        }
        Update: {
          amount?: number
          appointment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_payment_quotes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_payment_quotes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "customer_unified_activity"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          business_date: string
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          day_no: number
          day_seq: number
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          order_code: string
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
          visit_disposition: string | null
          visit_plan_id: string | null
          visit_reminded_at: string | null
        }
        ComputedFields: never
        Insert: {
          business_date?: string
          cancelled_by?: string | null
          cash_collected_amount?: number | null
          cash_collected_at?: string | null
          cash_outstanding_amount?: number | null
          cash_settled_at?: string | null
          client_claim_id?: string | null
          created_at?: string | null
          customer_avatar?: string | null
          customer_name?: string | null
          customer_user_id: string
          date_label?: string | null
          day_no?: number
          day_seq?: number
          delivery_address_line?: string | null
          delivery_eta_text?: string | null
          delivery_fee?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          fulfillment_type?: string
          id?: string
          is_asap?: boolean
          is_out_of_range?: boolean | null
          is_walk_in?: boolean
          notes?: string | null
          nudged_at?: string | null
          order_code?: string
          overdue_nudged_at?: string | null
          package_id?: string | null
          package_name?: string | null
          package_price?: number | null
          party_size?: number
          payment_amount?: number | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          photo_url?: string | null
          ready_at?: string | null
          requested_delivery_window?: string | null
          rescheduled_from?: string | null
          response_note?: string | null
          scheduled_for: string
          status?: string
          target_avatar?: string | null
          target_id: string
          target_name?: string | null
          target_owner_user_id: string
          target_package_key?: string | null
          target_type: string
          time_label?: string | null
          visit_disposition?: string | null
          visit_plan_id?: string | null
          visit_reminded_at?: string | null
        }
        Update: {
          business_date?: string
          cancelled_by?: string | null
          cash_collected_amount?: number | null
          cash_collected_at?: string | null
          cash_outstanding_amount?: number | null
          cash_settled_at?: string | null
          client_claim_id?: string | null
          created_at?: string | null
          customer_avatar?: string | null
          customer_name?: string | null
          customer_user_id?: string
          date_label?: string | null
          day_no?: number
          day_seq?: number
          delivery_address_line?: string | null
          delivery_eta_text?: string | null
          delivery_fee?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          fulfillment_type?: string
          id?: string
          is_asap?: boolean
          is_out_of_range?: boolean | null
          is_walk_in?: boolean
          notes?: string | null
          nudged_at?: string | null
          order_code?: string
          overdue_nudged_at?: string | null
          package_id?: string | null
          package_name?: string | null
          package_price?: number | null
          party_size?: number
          payment_amount?: number | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          photo_url?: string | null
          ready_at?: string | null
          requested_delivery_window?: string | null
          rescheduled_from?: string | null
          response_note?: string | null
          scheduled_for?: string
          status?: string
          target_avatar?: string | null
          target_id?: string
          target_name?: string | null
          target_owner_user_id?: string
          target_package_key?: string | null
          target_type?: string
          time_label?: string | null
          visit_disposition?: string | null
          visit_plan_id?: string | null
          visit_reminded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_rescheduled_from_fkey"
            columns: ["rescheduled_from"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_rescheduled_from_fkey"
            columns: ["rescheduled_from"]
            isOneToOne: false
            referencedRelation: "customer_unified_activity"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_target_owner_user_id_fkey"
            columns: ["target_owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      auth_bridge_attempts: {
        Row: {
          at: string
          bucket: string
          id: number
          key_hash: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          bucket: string
          id?: never
          key_hash: string
        }
        Update: {
          at?: string
          bucket?: string
          id?: never
          key_hash?: string
        }
        Relationships: []
      }
      blocked_slots: {
        Row: {
          created_at: string | null
          date: string | null
          id: string
          reason: string | null
          recurring: boolean
          target_id: string
          target_owner_user_id: string
          target_type: string
          time_label: string | null
          weekday: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          date?: string | null
          id?: string
          reason?: string | null
          recurring?: boolean
          target_id: string
          target_owner_user_id: string
          target_type: string
          time_label?: string | null
          weekday?: number | null
        }
        Update: {
          created_at?: string | null
          date?: string | null
          id?: string
          reason?: string | null
          recurring?: boolean
          target_id?: string
          target_owner_user_id?: string
          target_type?: string
          time_label?: string | null
          weekday?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "blocked_slots_target_owner_user_id_fkey"
            columns: ["target_owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          created_at: string | null
          id: string
          target_id: string
          target_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          target_id: string
          target_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          target_id?: string
          target_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      boosts: {
        Row: {
          boost_type: string
          created_at: string | null
          ends_at: string | null
          id: string
          starts_at: string | null
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          boost_type: string
          created_at?: string | null
          ends_at?: string | null
          id?: string
          starts_at?: string | null
          target_id: string
          target_type: string
        }
        Update: {
          boost_type?: string
          created_at?: string | null
          ends_at?: string | null
          id?: string
          starts_at?: string | null
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      bug_reports: {
        Row: {
          created_at: string | null
          description: string
          id: string
          reporter_role: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description: string
          id?: string
          reporter_role?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string
          id?: string
          reporter_role?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bug_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bulk_deal_pledges: {
        Row: {
          created_at: string
          deal_id: string
          delivery_address: string | null
          deposit_amount: number | null
          deposit_method: string | null
          deposit_reference: string | null
          deposit_status: string
          id: string
          notes: string | null
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deal_id: string
          delivery_address?: string | null
          deposit_amount?: number | null
          deposit_method?: string | null
          deposit_reference?: string | null
          deposit_status?: string
          id?: string
          notes?: string | null
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          deal_id?: string
          delivery_address?: string | null
          deposit_amount?: number | null
          deposit_method?: string | null
          deposit_reference?: string | null
          deposit_status?: string
          id?: string
          notes?: string | null
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bulk_deal_pledges_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "bulk_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bulk_deal_pledges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bulk_deal_tokens: {
        Row: {
          balance_due: number | null
          business_id: string | null
          created_at: string
          deal_id: string
          deposit_paid: number | null
          holder_user_id: string
          id: string
          issuer_user_id: string
          item_label: string | null
          pickup_pin: string | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          status: string
          token_code: string
          unit_price: number | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          balance_due?: number | null
          business_id?: string | null
          created_at?: string
          deal_id: string
          deposit_paid?: number | null
          holder_user_id: string
          id?: string
          issuer_user_id: string
          item_label?: string | null
          pickup_pin?: string | null
          quantity?: number
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
          token_code: string
          unit_price?: number | null
          valid_until?: string | null
        }
        Update: {
          balance_due?: number | null
          business_id?: string | null
          created_at?: string
          deal_id?: string
          deposit_paid?: number | null
          holder_user_id?: string
          id?: string
          issuer_user_id?: string
          item_label?: string | null
          pickup_pin?: string | null
          quantity?: number
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
          token_code?: string
          unit_price?: number | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bulk_deal_tokens_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bulk_deal_tokens_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "bulk_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bulk_deal_tokens_holder_user_id_fkey"
            columns: ["holder_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bulk_deal_tokens_issuer_user_id_fkey"
            columns: ["issuer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bulk_deals: {
        Row: {
          available_quota: number | null
          business_id: string
          catalog_item_id: string | null
          close_outcome: string | null
          closed_at: string | null
          closes_at: string | null
          created_at: string
          deposit_amount: number | null
          description: string | null
          fulfillment_type: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          image: string | null
          moq: number
          owner_user_id: string
          pledged_quantity: number
          regular_price: number
          status: Database["public"]["Enums"]["entity_status"]
          tiers: NonNullable<Json>
          title: string
        }
        ComputedFields: never
        Insert: {
          available_quota?: number | null
          business_id: string
          catalog_item_id?: string | null
          close_outcome?: string | null
          closed_at?: string | null
          closes_at?: string | null
          created_at?: string
          deposit_amount?: number | null
          description?: string | null
          fulfillment_type?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          image?: string | null
          moq?: number
          owner_user_id: string
          pledged_quantity?: number
          regular_price: number
          status?: Database["public"]["Enums"]["entity_status"]
          tiers?: NonNullable<Json>
          title: string
        }
        Update: {
          available_quota?: number | null
          business_id?: string
          catalog_item_id?: string | null
          close_outcome?: string | null
          closed_at?: string | null
          closes_at?: string | null
          created_at?: string
          deposit_amount?: number | null
          description?: string | null
          fulfillment_type?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          image?: string | null
          moq?: number
          owner_user_id?: string
          pledged_quantity?: number
          regular_price?: number
          status?: Database["public"]["Enums"]["entity_status"]
          tiers?: NonNullable<Json>
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "bulk_deals_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bulk_deals_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      business_access_sessions: {
        Row: {
          access_level: string
          business_id: string
          created_ip: string | null
          decided_at: string | null
          expires_at: string | null
          grantee_user_id: string
          id: string
          requested_at: string
          scopes: string[]
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          business_id: string
          created_ip?: string | null
          decided_at?: string | null
          expires_at?: string | null
          grantee_user_id: string
          id?: string
          requested_at?: string
          scopes?: string[]
          source?: string
          status?: string
        }
        Update: {
          access_level?: string
          business_id?: string
          created_ip?: string | null
          decided_at?: string | null
          expires_at?: string | null
          grantee_user_id?: string
          id?: string
          requested_at?: string
          scopes?: string[]
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_access_sessions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_access_sessions_grantee_user_id_fkey"
            columns: ["grantee_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      business_login_attempts: {
        Row: {
          attempted_by: string
          fail_count: number
          last_attempt_at: string
          locked_until: string | null
          login_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_by: string
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
          login_id: string
        }
        Update: {
          attempted_by?: string
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
          login_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_login_attempts_attempted_by_fkey"
            columns: ["attempted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      business_login_credentials: {
        Row: {
          access_level: string
          business_id: string
          created_at: string
          is_enabled: boolean
          login_id: string
          password_hash: string
          require_approval: boolean
          scopes: string[]
          session_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          business_id: string
          created_at?: string
          is_enabled?: boolean
          login_id: string
          password_hash: string
          require_approval?: boolean
          scopes?: string[]
          session_hours?: number
          updated_at?: string
        }
        Update: {
          access_level?: string
          business_id?: string
          created_at?: string
          is_enabled?: boolean
          login_id?: string
          password_hash?: string
          require_approval?: boolean
          scopes?: string[]
          session_hours?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_login_credentials_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_packages: {
        Row: {
          business_id: string
          created_at: string
          desc: string
          duration: string
          id: string
          instant_book: boolean
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          desc?: string
          duration?: string
          id?: string
          instant_book?: boolean
          name: string
          price: number
        }
        Update: {
          business_id?: string
          created_at?: string
          desc?: string
          duration?: string
          id?: string
          instant_book?: boolean
          name?: string
          price?: number
        }
        Relationships: [
          {
            foreignKeyName: "business_packages_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_portfolio_items: {
        Row: {
          business_id: string
          caption: string | null
          created_at: string | null
          id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          caption?: string | null
          created_at?: string | null
          id?: string
          url: string
        }
        Update: {
          business_id?: string
          caption?: string | null
          created_at?: string | null
          id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_portfolio_items_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_qna: {
        Row: {
          answer: string | null
          answered_at: string | null
          asker_user_id: string
          business_id: string
          created_at: string | null
          id: string
          question: string
          upvotes: number
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          asker_user_id: string
          business_id: string
          created_at?: string | null
          id?: string
          question: string
          upvotes?: number
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          asker_user_id?: string
          business_id?: string
          created_at?: string | null
          id?: string
          question?: string
          upvotes?: number
        }
        Relationships: [
          {
            foreignKeyName: "business_qna_asker_user_id_fkey"
            columns: ["asker_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_qna_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_team_members: {
        Row: {
          avatar: string
          business_id: string
          created_at: string
          id: string
          name: string
          phone: string
          role: string
        }
        ComputedFields: never
        Insert: {
          avatar?: string
          business_id: string
          created_at?: string
          id?: string
          name: string
          phone: string
          role?: string
        }
        Update: {
          avatar?: string
          business_id?: string
          created_at?: string
          id?: string
          name?: string
          phone?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_team_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_view_logs: {
        Row: {
          business_id: string
          id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          id?: string
          viewed_at?: string
        }
        Update: {
          business_id?: string
          id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_view_logs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          aadhaar_doc_url: string | null
          address_line1: string | null
          available_until: string | null
          bookings_enabled: boolean | null
          enabled_features: string[] | null
          features_configured: boolean
          boost_reminder_sent: boolean
          boosted_until: string | null
          broadcast_radius: number
          broadcast_radius_km: number | null
          call_count: number | null
          category_id: string | null
          category_name: string | null
          city: string | null
          cover_image: string | null
          created_at: string | null
          default_slot_capacity: number
          deleted_at: string | null
          delivery_enabled: boolean
          delivery_fee: number
          delivery_prep_min: number
          delivery_proof_allowed: boolean
          delivery_radius_km: number | null
          delivery_time: string | null
          deposit_percent: number
          description: string | null
          directions_count: number | null
          disabled_at: string | null
          email: string | null
          free_delivery_above: number | null
          fulfillment_capabilities: Json | null
          gallery: string[] | null
          geom: unknown
          has_upi: boolean
          hours: string | null
          id: string
          is_available_now: boolean | null
          is_boosted: boolean | null
          is_featured: boolean | null
          is_new: boolean | null
          is_open_now: boolean | null
          is_verified: boolean | null
          lat: number | null
          lead_credits: number
          lng: number | null
          location_public: boolean | null
          location_review_status: string
          max_concurrent_bookings: number | null
          min_order_amount: number
          name: string
          offer_text: string | null
          opening_date: string | null
          operating_model:
            | Database["public"]["Enums"]["business_operating_model"]
            | null
          owner_enabled: boolean
          owner_user_id: string | null
          package_key: string | null
          package_mismatch_dismissed_category: string | null
          pan_doc_url: string | null
          payment_timing: string
          pending_lat: number | null
          pending_lng: number | null
          pending_location_requested_at: string | null
          phone: string | null
          pincode: string | null
          price_for_two: number | null
          pro_until: string | null
          rating_avg: number | null
          rating_count: number | null
          rejection_reason: string | null
          show_email_publicly: boolean | null
          show_phone_publicly: boolean | null
          slug: string | null
          special_hours: Json | null
          status: Database["public"]["Enums"]["entity_status"] | null
          stay_profile: Json | null
          sub_category: string | null
          tags: string[] | null
          upi_id: string | null
          upi_qr_path: string | null
          verification_document_url: string | null
          verification_documents: string[]
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          view_count: number | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          aadhaar_doc_url?: string | null
          address_line1?: string | null
          available_until?: string | null
          bookings_enabled?: boolean | null
          enabled_features?: string[] | null
          features_configured?: boolean
          boost_reminder_sent?: boolean
          boosted_until?: string | null
          broadcast_radius?: number
          broadcast_radius_km?: number | null
          call_count?: number | null
          category_id?: string | null
          category_name?: string | null
          city?: string | null
          cover_image?: string | null
          created_at?: string | null
          default_slot_capacity?: number
          deleted_at?: string | null
          delivery_enabled?: boolean
          delivery_fee?: number
          delivery_prep_min?: number
          delivery_proof_allowed?: boolean
          delivery_radius_km?: number | null
          delivery_time?: string | null
          deposit_percent?: number
          description?: string | null
          directions_count?: number | null
          disabled_at?: string | null
          email?: string | null
          free_delivery_above?: number | null
          fulfillment_capabilities?: Json | null
          gallery?: string[] | null
          geom?: unknown
          has_upi?: boolean
          hours?: string | null
          id?: string
          is_available_now?: boolean | null
          is_boosted?: boolean | null
          is_featured?: boolean | null
          is_new?: boolean | null
          is_open_now?: boolean | null
          is_verified?: boolean | null
          lat?: number | null
          lead_credits?: number
          lng?: number | null
          location_public?: boolean | null
          location_review_status?: string
          max_concurrent_bookings?: number | null
          min_order_amount?: number
          name: string
          offer_text?: string | null
          opening_date?: string | null
          operating_model?:
            | Database["public"]["Enums"]["business_operating_model"]
            | null
          owner_enabled?: boolean
          owner_user_id?: string | null
          package_key?: string | null
          package_mismatch_dismissed_category?: string | null
          pan_doc_url?: string | null
          payment_timing?: string
          pending_lat?: number | null
          pending_lng?: number | null
          pending_location_requested_at?: string | null
          phone?: string | null
          pincode?: string | null
          price_for_two?: number | null
          pro_until?: string | null
          rating_avg?: number | null
          rating_count?: number | null
          rejection_reason?: string | null
          show_email_publicly?: boolean | null
          show_phone_publicly?: boolean | null
          slug?: string | null
          special_hours?: Json | null
          status?: Database["public"]["Enums"]["entity_status"] | null
          stay_profile?: Json | null
          sub_category?: string | null
          tags?: string[] | null
          upi_id?: string | null
          upi_qr_path?: string | null
          verification_document_url?: string | null
          verification_documents?: string[]
          verification_reason?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
          view_count?: number | null
          whatsapp?: string | null
        }
        Update: {
          aadhaar_doc_url?: string | null
          address_line1?: string | null
          available_until?: string | null
          bookings_enabled?: boolean | null
          enabled_features?: string[] | null
          features_configured?: boolean
          boost_reminder_sent?: boolean
          boosted_until?: string | null
          broadcast_radius?: number
          broadcast_radius_km?: number | null
          call_count?: number | null
          category_id?: string | null
          category_name?: string | null
          city?: string | null
          cover_image?: string | null
          created_at?: string | null
          default_slot_capacity?: number
          deleted_at?: string | null
          delivery_enabled?: boolean
          delivery_fee?: number
          delivery_prep_min?: number
          delivery_proof_allowed?: boolean
          delivery_radius_km?: number | null
          delivery_time?: string | null
          deposit_percent?: number
          description?: string | null
          directions_count?: number | null
          disabled_at?: string | null
          email?: string | null
          free_delivery_above?: number | null
          fulfillment_capabilities?: Json | null
          gallery?: string[] | null
          geom?: unknown
          has_upi?: boolean
          hours?: string | null
          id?: string
          is_available_now?: boolean | null
          is_boosted?: boolean | null
          is_featured?: boolean | null
          is_new?: boolean | null
          is_open_now?: boolean | null
          is_verified?: boolean | null
          lat?: number | null
          lead_credits?: number
          lng?: number | null
          location_public?: boolean | null
          location_review_status?: string
          max_concurrent_bookings?: number | null
          min_order_amount?: number
          name?: string
          offer_text?: string | null
          opening_date?: string | null
          operating_model?:
            | Database["public"]["Enums"]["business_operating_model"]
            | null
          owner_enabled?: boolean
          owner_user_id?: string | null
          package_key?: string | null
          package_mismatch_dismissed_category?: string | null
          pan_doc_url?: string | null
          payment_timing?: string
          pending_lat?: number | null
          pending_lng?: number | null
          pending_location_requested_at?: string | null
          phone?: string | null
          pincode?: string | null
          price_for_two?: number | null
          pro_until?: string | null
          rating_avg?: number | null
          rating_count?: number | null
          rejection_reason?: string | null
          show_email_publicly?: boolean | null
          show_phone_publicly?: boolean | null
          slug?: string | null
          special_hours?: Json | null
          status?: Database["public"]["Enums"]["entity_status"] | null
          stay_profile?: Json | null
          sub_category?: string | null
          tags?: string[] | null
          upi_id?: string | null
          upi_qr_path?: string | null
          verification_document_url?: string | null
          verification_documents?: string[]
          verification_reason?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
          view_count?: number | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "businesses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "businesses_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_items: {
        Row: {
          best_seller: boolean | null
          business_id: string | null
          description: string | null
          id: string
          image: string | null
          inventory_type: string
          is_food: boolean
          is_veg: boolean | null
          max_party_size: number
          name: string
          price: number
          provider_id: string | null
          quantity: number | null
          sale_price: number | null
          slot_capacity: number | null
          sort_order: number | null
          stock_status: Database["public"]["Enums"]["stock_status"] | null
        }
        ComputedFields: never
        Insert: {
          best_seller?: boolean | null
          business_id?: string | null
          description?: string | null
          id?: string
          image?: string | null
          inventory_type?: string
          is_food?: boolean
          is_veg?: boolean | null
          max_party_size?: number
          name: string
          price: number
          provider_id?: string | null
          quantity?: number | null
          sale_price?: number | null
          slot_capacity?: number | null
          sort_order?: number | null
          stock_status?: Database["public"]["Enums"]["stock_status"] | null
        }
        Update: {
          best_seller?: boolean | null
          business_id?: string | null
          description?: string | null
          id?: string
          image?: string | null
          inventory_type?: string
          is_food?: boolean
          is_veg?: boolean | null
          max_party_size?: number
          name?: string
          price?: number
          provider_id?: string | null
          quantity?: number | null
          sale_price?: number | null
          slot_capacity?: number | null
          sort_order?: number | null
          stock_status?: Database["public"]["Enums"]["stock_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_items_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_items_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          color: string | null
          icon: string | null
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          package_key: string | null
          parent_id: string | null
          rejection_reason: string | null
          slug: string
          status: Database["public"]["Enums"]["entity_status"] | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          icon?: string | null
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          package_key?: string | null
          parent_id?: string | null
          rejection_reason?: string | null
          slug: string
          status?: Database["public"]["Enums"]["entity_status"] | null
        }
        Update: {
          color?: string | null
          icon?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          name?: string
          package_key?: string | null
          parent_id?: string | null
          rejection_reason?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["entity_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      client_errors: {
        Row: {
          app_version: string | null
          context: Json | null
          created_at: string | null
          id: string
          kind: string
          message: string | null
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          context?: Json | null
          created_at?: string | null
          id?: string
          kind: string
          message?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          app_version?: string | null
          context?: Json | null
          created_at?: string | null
          id?: string
          kind?: string
          message?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      comment_reactions: {
        Row: {
          comment_id: string
          created_at: string
          emoji: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          emoji: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          emoji?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          allow_comments?: boolean
          area?: string | null
          author_avatar?: string | null
          author_name?: string
          author_ref_id?: string | null
          author_type?: string
          author_user_id?: string | null
          body?: string | null
          comment_policy: string
          comments_count?: number | null
          created_at?: string | null
          expires_at?: string | null
          geom?: unknown
          hidden_at?: string | null
          hidden_reason?: string | null
          hide_like_count?: boolean
          id?: string
          image?: string | null
          image_alt?: string | null
          last_seen?: string | null
          lat?: number | null
          likes_count?: number | null
          lng?: number | null
          media?: string[]
          pickup_note?: string | null
          poll_ended_notified_at?: string | null
          poll_ends_at?: string | null
          poll_options?: Json | null
          recommendations?: Json | null
          resolved?: boolean | null
          reward?: string | null
          severity?: string | null
          show_on_profile?: boolean
          tagged_listing?: Json | null
          title: string
          type: string
        }
        Update: {
          allow_comments?: boolean
          area?: string | null
          author_avatar?: string | null
          author_name?: string
          author_ref_id?: string | null
          author_type?: string
          author_user_id?: string | null
          body?: string | null
          comment_policy?: string
          comments_count?: number | null
          created_at?: string | null
          expires_at?: string | null
          geom?: unknown
          hidden_at?: string | null
          hidden_reason?: string | null
          hide_like_count?: boolean
          id?: string
          image?: string | null
          image_alt?: string | null
          last_seen?: string | null
          lat?: number | null
          likes_count?: number | null
          lng?: number | null
          media?: string[]
          pickup_note?: string | null
          poll_ended_notified_at?: string | null
          poll_ends_at?: string | null
          poll_options?: Json | null
          recommendations?: Json | null
          resolved?: boolean | null
          reward?: string | null
          severity?: string | null
          show_on_profile?: boolean
          tagged_listing?: Json | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_posts_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string | null
          has_unread_a: boolean | null
          has_unread_b: boolean | null
          id: string
          last_message_at: string | null
          last_message_preview: string | null
          last_read_at_a: string | null
          last_read_at_b: string | null
          last_replied_at: string | null
          last_replier_id: string | null
          participant_a: string
          participant_b: string
          subject_avatar: string | null
          subject_id: string | null
          subject_name: string | null
          subject_owner_id: string | null
          subject_type: string | null
          team_entity_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          has_unread_a?: boolean | null
          has_unread_b?: boolean | null
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          last_read_at_a?: string | null
          last_read_at_b?: string | null
          last_replied_at?: string | null
          last_replier_id?: string | null
          participant_a: string
          participant_b: string
          subject_avatar?: string | null
          subject_id?: string | null
          subject_name?: string | null
          subject_owner_id?: string | null
          subject_type?: string | null
          team_entity_id?: string | null
        }
        Update: {
          created_at?: string | null
          has_unread_a?: boolean | null
          has_unread_b?: boolean | null
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          last_read_at_a?: string | null
          last_read_at_b?: string | null
          last_replied_at?: string | null
          last_replier_id?: string | null
          participant_a?: string
          participant_b?: string
          subject_avatar?: string | null
          subject_id?: string | null
          subject_name?: string | null
          subject_owner_id?: string | null
          subject_type?: string | null
          team_entity_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_participant_a_fkey"
            columns: ["participant_a"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_participant_b_fkey"
            columns: ["participant_b"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_payments: {
        Row: {
          amount: number
          confirmed_at: string | null
          created_at: string
          id: string
          method: string
          note: string | null
          payer_avatar: string | null
          payer_name: string | null
          payer_user_id: string
          reference: string | null
          status: string
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_at?: string | null
          created_at?: string
          id?: string
          method: string
          note?: string | null
          payer_avatar?: string | null
          payer_name?: string | null
          payer_user_id: string
          reference?: string | null
          status?: string
          target_id: string
          target_name?: string | null
          target_owner_user_id: string
          target_type: string
        }
        Update: {
          amount?: number
          confirmed_at?: string | null
          created_at?: string
          id?: string
          method?: string
          note?: string | null
          payer_avatar?: string | null
          payer_name?: string | null
          payer_user_id?: string
          reference?: string | null
          status?: string
          target_id?: string
          target_name?: string | null
          target_owner_user_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_payments_payer_user_id_fkey"
            columns: ["payer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_payments_target_owner_user_id_fkey"
            columns: ["target_owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_onboarding_state: {
        Row: {
          age_confirmed_at: string | null
          step: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          age_confirmed_at?: string | null
          step?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          age_confirmed_at?: string | null
          step?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_onboarding_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_customer_numbers: {
        Row: {
          business_date: string
          created_at: string
          customer_user_id: string | null
          day_no: number
          target_id: string
        }
        ComputedFields: never
        Insert: {
          business_date: string
          created_at?: string
          customer_user_id?: string | null
          day_no: number
          target_id: string
        }
        Update: {
          business_date?: string
          created_at?: string
          customer_user_id?: string | null
          day_no?: number
          target_id?: string
        }
        Relationships: []
      }
      delivery_agent_duty: {
        Row: {
          on_duty: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          on_duty?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          on_duty?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_agent_duty_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_batches: {
        Row: {
          accepted_at: string | null
          accuracy: number | null
          agent_user_id: string
          business_id: string
          completed_at: string | null
          created_at: string
          heading: number | null
          id: string
          lat: number | null
          lng: number | null
          position_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accuracy?: number | null
          agent_user_id: string
          business_id: string
          completed_at?: string | null
          created_at?: string
          heading?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          position_at?: string | null
          status?: string
        }
        Update: {
          accepted_at?: string | null
          accuracy?: number | null
          agent_user_id?: string
          business_id?: string
          completed_at?: string | null
          created_at?: string
          heading?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          position_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_batches_agent_user_id_fkey"
            columns: ["agent_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_batches_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_location_history: {
        Row: {
          accuracy: number | null
          agent_user_id: string
          created_at: string
          delivery_id: string
          heading: number | null
          id: string
          lat: number
          lng: number
          recorded_at: string
          simulated: boolean | null
          speed: number | null
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          agent_user_id: string
          created_at?: string
          delivery_id: string
          heading?: number | null
          id?: string
          lat: number
          lng: number
          recorded_at?: string
          simulated?: boolean | null
          speed?: number | null
        }
        Update: {
          accuracy?: number | null
          agent_user_id?: string
          created_at?: string
          delivery_id?: string
          heading?: number | null
          id?: string
          lat?: number
          lng?: number
          recorded_at?: string
          simulated?: boolean | null
          speed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_location_history_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "appointment_deliveries"
            referencedColumns: ["id"]
          },
        ]
      }
      emergency_contacts: {
        Row: {
          contact_user_id: string
          created_at: string | null
          id: string
          owner_user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_user_id: string
          created_at?: string | null
          id?: string
          owner_user_id: string
        }
        Update: {
          contact_user_id?: string
          created_at?: string | null
          id?: string
          owner_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emergency_contacts_contact_user_id_fkey"
            columns: ["contact_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emergency_contacts_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      endorsements: {
        Row: {
          created_at: string | null
          from_user_id: string
          id: string
          provider_id: string
          skill: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          from_user_id: string
          id?: string
          provider_id: string
          skill: string
        }
        Update: {
          created_at?: string | null
          from_user_id?: string
          id?: string
          provider_id?: string
          skill?: string
        }
        Relationships: [
          {
            foreignKeyName: "endorsements_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endorsements_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_password_attempts: {
        Row: {
          attempted_by: string
          fail_count: number
          kind: string
          last_attempt_at: string
          locked_until: string | null
          lockout_count: number
          owner_user_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_by?: string
          fail_count?: number
          kind: string
          last_attempt_at?: string
          locked_until?: string | null
          lockout_count?: number
          owner_user_id: string
        }
        Update: {
          attempted_by?: string
          fail_count?: number
          kind?: string
          last_attempt_at?: string
          locked_until?: string | null
          lockout_count?: number
          owner_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_password_attempts_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_recovery_attempts: {
        Row: {
          fail_count: number
          kind: string
          last_attempt_at: string
          locked_until: string | null
          owner_user_id: string
        }
        ComputedFields: never
        Insert: {
          fail_count?: number
          kind: string
          last_attempt_at?: string
          locked_until?: string | null
          owner_user_id: string
        }
        Update: {
          fail_count?: number
          kind?: string
          last_attempt_at?: string
          locked_until?: string | null
          owner_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_recovery_attempts_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          actor_role: string | null
          app_version: string | null
          created_at: string
          id: string
          name: string
          platform: string | null
          props: NonNullable<Json>
          seller_id: string | null
          seller_type: string | null
          session_id: string | null
          source: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_role?: string | null
          app_version?: string | null
          created_at?: string
          id?: string
          name: string
          platform?: string | null
          props?: NonNullable<Json>
          seller_id?: string | null
          seller_type?: string | null
          session_id?: string | null
          source?: string
          user_id?: string | null
        }
        Update: {
          actor_role?: string | null
          app_version?: string | null
          created_at?: string
          id?: string
          name?: string
          platform?: string | null
          props?: NonNullable<Json>
          seller_id?: string | null
          seller_type?: string | null
          session_id?: string | null
          source?: string
          user_id?: string | null
        }
        Relationships: []
      }
      fcm_tokens: {
        Row: {
          created_at: string | null
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          platform: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fcm_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_requests: {
        Row: {
          created_at: string
          requester_user_id: string
          target_user_id: string
        }
        Insert: {
          created_at?: string
          requester_user_id: string
          target_user_id: string
        }
        Update: {
          created_at?: string
          requester_user_id?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_requests_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_requests_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string | null
          follower_user_id: string
          id: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          follower_user_id: string
          id?: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string | null
          follower_user_id?: string
          id?: string
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_user_id_fkey"
            columns: ["follower_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_passes: {
        Row: {
          created_at: string | null
          id: string
          issued_by_user_id: string
          provider_user_id: string
          purpose: string
          society_id: string
          status: string
          valid_from: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          issued_by_user_id: string
          provider_user_id: string
          purpose?: string
          society_id: string
          status?: string
          valid_from?: string
          valid_until: string
        }
        Update: {
          created_at?: string | null
          id?: string
          issued_by_user_id?: string
          provider_user_id?: string
          purpose?: string
          society_id?: string
          status?: string
          valid_from?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "gate_passes_issued_by_user_id_fkey"
            columns: ["issued_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_passes_provider_user_id_fkey"
            columns: ["provider_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_passes_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      group_buy_tokens: {
        Row: {
          agreement_id: string
          business_id: string | null
          created_at: string
          holder_user_id: string
          id: string
          issuer_user_id: string
          item_label: string | null
          pickup_pin: string | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          request_id: string
          status: string
          token_code: string
          unit_price: number | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_id: string
          business_id?: string | null
          created_at?: string
          holder_user_id: string
          id?: string
          issuer_user_id: string
          item_label?: string | null
          pickup_pin?: string | null
          quantity?: number
          redeemed_at?: string | null
          redeemed_by?: string | null
          request_id: string
          status?: string
          token_code: string
          unit_price?: number | null
          valid_until?: string | null
        }
        Update: {
          agreement_id?: string
          business_id?: string | null
          created_at?: string
          holder_user_id?: string
          id?: string
          issuer_user_id?: string
          item_label?: string | null
          pickup_pin?: string | null
          quantity?: number
          redeemed_at?: string | null
          redeemed_by?: string | null
          request_id?: string
          status?: string
          token_code?: string
          unit_price?: number | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_buy_tokens_holder_user_id_fkey"
            columns: ["holder_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_buy_tokens_issuer_user_id_fkey"
            columns: ["issuer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      handoff_attempts: {
        Row: {
          delivery_id: string
          fail_count: number
          last_attempt_at: string
          locked_until: string | null
        }
        ComputedFields: never
        Insert: {
          delivery_id: string
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
        }
        Update: {
          delivery_id?: string
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "handoff_attempts_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: true
            referencedRelation: "appointment_deliveries"
            referencedColumns: ["id"]
          },
        ]
      }
      leaderboard_points: {
        Row: {
          points: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          points?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          points?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          business_id: string | null
          created_at: string | null
          from_user_id: string | null
          handled: boolean | null
          id: string
          kind: string
          note: string | null
          provider_id: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string | null
          from_user_id?: string | null
          handled?: boolean | null
          id?: string
          kind: string
          note?: string | null
          provider_id?: string | null
        }
        Update: {
          business_id?: string | null
          created_at?: string | null
          from_user_id?: string | null
          handled?: boolean | null
          id?: string
          kind?: string
          note?: string | null
          provider_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      live_share_recipients: {
        Row: {
          conversation_id: string | null
          message_id: string | null
          recipient_user_id: string
          share_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          message_id?: string | null
          recipient_user_id: string
          share_id: string
        }
        Update: {
          conversation_id?: string | null
          message_id?: string | null
          recipient_user_id?: string
          share_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_share_recipients_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_share_recipients_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "live_shares"
            referencedColumns: ["id"]
          },
        ]
      }
      live_shares: {
        Row: {
          accuracy: number | null
          ended_at: string | null
          expires_at: string
          heading: number | null
          id: string
          lat: number | null
          lng: number | null
          sharer_user_id: string
          started_at: string | null
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          ended_at?: string | null
          expires_at?: string
          heading?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          sharer_user_id: string
          started_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          accuracy?: number | null
          ended_at?: string | null
          expires_at?: string
          heading?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          sharer_user_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "live_shares_sharer_user_id_fkey"
            columns: ["sharer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_category_change_requests: {
        Row: {
          id: string
          business_id: string | null
          provider_id: string | null
          listing_name: string
          current_category_name: string | null
          requested_category_id: string
          requested_category_name: string
          status: string
          requested_at: string
          reviewed_at: string | null
        }
        Insert: {
          id?: string
          business_id?: string | null
          provider_id?: string | null
          listing_name: string
          current_category_name?: string | null
          requested_category_id: string
          requested_category_name: string
          status?: string
          requested_at?: string
          reviewed_at?: string | null
        }
        Update: {
          id?: string
          business_id?: string | null
          provider_id?: string | null
          listing_name?: string
          current_category_name?: string | null
          requested_category_id?: string
          requested_category_name?: string
          status?: string
          requested_at?: string
          reviewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_category_change_requests_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_category_change_requests_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_category_change_requests_requested_category_id_fkey"
            columns: ["requested_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_private_contacts: {
        Row: {
          address_line1: string | null
          email: string | null
          lat: number | null
          lng: number | null
          phone: string | null
          target_id: string
          target_type: string
          updated_at: string
          upi_id: string | null
          whatsapp: string | null
        }
        Insert: {
          address_line1?: string | null
          email?: string | null
          lat?: number | null
          lng?: number | null
          phone?: string | null
          target_id: string
          target_type: string
          updated_at?: string
          upi_id?: string | null
          whatsapp?: string | null
        }
        Update: {
          address_line1?: string | null
          email?: string | null
          lat?: number | null
          lng?: number | null
          phone?: string | null
          target_id?: string
          target_type?: string
          updated_at?: string
          upi_id?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      listing_pending_relocations: {
        Row: {
          business_id: string
          owner_user_id: string
          pending_lat: number
          pending_lng: number
          requested_at: string
        }
        Insert: {
          business_id: string
          owner_user_id: string
          pending_lat: number
          pending_lng: number
          requested_at?: string
        }
        Update: {
          business_id?: string
          owner_user_id?: string
          pending_lat?: number
          pending_lng?: number
          requested_at?: string
        }
        Relationships: []
      }
      listing_verification_docs: {
        Row: {
          owner_user_id: string
          target_id: string
          target_type: string
          updated_at: string
          verification_document_url: string | null
          verification_documents: string[]
        }
        Insert: {
          owner_user_id: string
          target_id: string
          target_type: string
          updated_at?: string
          verification_document_url?: string | null
          verification_documents?: string[]
        }
        Update: {
          owner_user_id?: string
          target_id?: string
          target_type?: string
          updated_at?: string
          verification_document_url?: string | null
          verification_documents?: string[]
        }
        Relationships: []
      }
      listing_verification_notes: {
        Row: {
          target_id: string
          target_type: string
          updated_at: string
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
        }
        Insert: {
          target_id: string
          target_type: string
          updated_at?: string
          verification_reason?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
        }
        Update: {
          target_id?: string
          target_type?: string
          updated_at?: string
          verification_reason?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
        }
        Relationships: []
      }
      location_share_grants: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          owner_user_id: string
          requester_user_id: string
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          owner_user_id: string
          requester_user_id: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          owner_user_id?: string
          requester_user_id?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "location_share_grants_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_share_grants_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_cards: {
        Row: {
          business_id: string
          created_at: string | null
          id: string
          is_active: boolean | null
          reward: string
          target: number
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          reward?: string
          target?: number
        }
        Update: {
          business_id?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          reward?: string
          target?: number
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_cards_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string | null
          entity_avatar: string | null
          entity_id: string | null
          entity_name: string | null
          id: string
          image_url: string | null
          kind: string | null
          meta: Json | null
          sender_id: string
          sender_role: string | null
          staff_alias: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string | null
          entity_avatar?: string | null
          entity_id?: string | null
          entity_name?: string | null
          id?: string
          image_url?: string | null
          kind?: string | null
          meta?: Json | null
          sender_id: string
          sender_role?: string | null
          staff_alias?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string | null
          entity_avatar?: string | null
          entity_id?: string | null
          entity_name?: string | null
          id?: string
          image_url?: string | null
          kind?: string | null
          meta?: Json | null
          sender_id?: string
          sender_role?: string | null
          staff_alias?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_settings: {
        Row: {
          content_check_enabled: boolean
          id: boolean
          report_hide_threshold: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_check_enabled?: boolean
          id?: boolean
          report_hide_threshold?: number
          updated_at?: string
        }
        Update: {
          content_check_enabled?: boolean
          id?: boolean
          report_hide_threshold?: number
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string | null
          deep_link: string
          entity_id: string | null
          entity_type: string | null
          id: string
          is_read: boolean | null
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string | null
          deep_link?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_read?: boolean | null
          metadata?: Json | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string | null
          deep_link?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_read?: boolean | null
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          business_id: string | null
          code: string | null
          description: string | null
          id: string
          is_active: boolean | null
          title: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          code?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          title: string
          valid_until?: string | null
        }
        Update: {
          business_id?: string | null
          code?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          title?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor: string | null
          appointment_id: string
          created_at: string
          delivery_id: string | null
          detail: NonNullable<Json>
          event: string
          id: number
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          appointment_id: string
          created_at?: string
          delivery_id?: string | null
          detail?: NonNullable<Json>
          event: string
          id?: never
        }
        Update: {
          actor?: string | null
          appointment_id?: string
          created_at?: string
          delivery_id?: string | null
          detail?: NonNullable<Json>
          event?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "order_events_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_events_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "customer_unified_activity"
            referencedColumns: ["id"]
          },
        ]
      }
      package_switch_audit: {
        Row: {
          actor_user_id: string
          business_id: string
          created_at: string
          id: string
          new_package_key: string
          old_package_key: string | null
          open_orders_count: number
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          business_id: string
          created_at?: string
          id?: string
          new_package_key: string
          old_package_key?: string | null
          open_orders_count?: number
          reason?: string | null
        }
        Update: {
          actor_user_id?: string
          business_id?: string
          created_at?: string
          id?: string
          new_package_key?: string
          old_package_key?: string | null
          open_orders_count?: number
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "package_switch_audit_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      pg_rent_dues: {
        Row: {
          amount: number
          billing_month: string
          business_id: string
          claimed_at: string | null
          claimed_by_user_id: string | null
          confirmed_at: string | null
          confirmed_by_user_id: string | null
          created_at: string
          due_date: string
          id: string
          payment_method: string | null
          reference: string | null
          rejection_reason: string | null
          resident_id: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          billing_month: string
          business_id: string
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          confirmed_at?: string | null
          confirmed_by_user_id?: string | null
          created_at?: string
          due_date: string
          id?: string
          payment_method?: string | null
          reference?: string | null
          rejection_reason?: string | null
          resident_id: string
          status?: string
          title?: string
        }
        Update: {
          amount?: number
          billing_month?: string
          business_id?: string
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          confirmed_at?: string | null
          confirmed_by_user_id?: string | null
          created_at?: string
          due_date?: string
          id?: string
          payment_method?: string | null
          reference?: string | null
          rejection_reason?: string | null
          resident_id?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "pg_rent_dues_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pg_rent_dues_resident_id_fkey"
            columns: ["resident_id"]
            isOneToOne: false
            referencedRelation: "pg_residents"
            referencedColumns: ["id"]
          },
        ]
      }
      pg_residents: {
        Row: {
          bed_label: string | null
          business_id: string
          catalog_item_id: string | null
          created_at: string
          deposit_amount: number
          due_day: number
          id: string
          invite_code: string | null
          link_status: string
          monthly_rent: number
          move_in_date: string
          move_out_date: string | null
          notes: string | null
          resident_name: string
          resident_phone: string
          room_label: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bed_label?: string | null
          business_id: string
          catalog_item_id?: string | null
          created_at?: string
          deposit_amount?: number
          due_day?: number
          id?: string
          invite_code?: string | null
          link_status?: string
          monthly_rent: number
          move_in_date?: string
          move_out_date?: string | null
          notes?: string | null
          resident_name: string
          resident_phone: string
          room_label: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          bed_label?: string | null
          business_id?: string
          catalog_item_id?: string | null
          created_at?: string
          deposit_amount?: number
          due_day?: number
          id?: string
          invite_code?: string | null
          link_status?: string
          monthly_rent?: number
          move_in_date?: string
          move_out_date?: string | null
          notes?: string | null
          resident_name?: string
          resident_phone?: string
          room_label?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pg_residents_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      pg_tickets: {
        Row: {
          business_id: string
          category: string
          created_at: string
          created_by_user_id: string
          description: string | null
          id: string
          resident_id: string
          resolution_note: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          category?: string
          created_at?: string
          created_by_user_id: string
          description?: string | null
          id?: string
          resident_id: string
          resolution_note?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          category?: string
          created_at?: string
          created_by_user_id?: string
          description?: string | null
          id?: string
          resident_id?: string
          resolution_note?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pg_tickets_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pg_tickets_resident_id_fkey"
            columns: ["resident_id"]
            isOneToOne: false
            referencedRelation: "pg_residents"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_login_lease: {
        Row: {
          leased_until: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          leased_until: string
          user_id: string
        }
        Update: {
          leased_until?: string
          user_id?: string
        }
        Relationships: []
      }
      places: {
        Row: {
          address_line1: string | null
          best_time_to_visit: string | null
          category: string
          city: string | null
          cover_image: string | null
          created_at: string
          description: string | null
          difficulty: string | null
          distance_from_city_km: number | null
          entry_fee: string | null
          gallery: string[]
          geom: unknown
          how_to_reach: string | null
          id: string
          lat: number | null
          lng: number | null
          name: string
          opening_hours: string | null
          parking_info: string | null
          rejection_reason: string | null
          safety_tips: string | null
          status: Database["public"]["Enums"]["entity_status"]
          submitted_by_user_id: string
          visit_duration: string | null
          weather_note: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          best_time_to_visit?: string | null
          category: string
          city?: string | null
          cover_image?: string | null
          created_at?: string
          description?: string | null
          difficulty?: string | null
          distance_from_city_km?: number | null
          entry_fee?: string | null
          gallery?: string[]
          geom?: unknown
          how_to_reach?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          opening_hours?: string | null
          parking_info?: string | null
          rejection_reason?: string | null
          safety_tips?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          submitted_by_user_id: string
          visit_duration?: string | null
          weather_note?: string | null
        }
        Update: {
          address_line1?: string | null
          best_time_to_visit?: string | null
          category?: string
          city?: string | null
          cover_image?: string | null
          created_at?: string
          description?: string | null
          difficulty?: string | null
          distance_from_city_km?: number | null
          entry_fee?: string | null
          gallery?: string[]
          geom?: unknown
          how_to_reach?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          opening_hours?: string | null
          parking_info?: string | null
          rejection_reason?: string | null
          safety_tips?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          submitted_by_user_id?: string
          visit_duration?: string | null
          weather_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "places_submitted_by_user_id_fkey"
            columns: ["submitted_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string | null
          option_id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          option_id: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          option_id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_items: {
        Row: {
          caption: string | null
          id: string
          provider_id: string | null
          sort_order: number | null
          url: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          id?: string
          provider_id?: string | null
          sort_order?: number | null
          url: string
        }
        Update: {
          caption?: string | null
          id?: string
          provider_id?: string | null
          sort_order?: number | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_items_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_switches: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          author_avatar: string | null
          author_name: string
          author_user_id: string | null
          body: string
          created_at: string | null
          edited_at: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          listing_id: string | null
          listing_type: string | null
          mentions: NonNullable<Json>
          parent_id: string | null
          phone_visibility: string | null
          pinned_at: string | null
          post_id: string
          shared_phone: string | null
        }
        ComputedFields: never
        Insert: {
          author_avatar?: string | null
          author_name?: string
          author_user_id?: string | null
          body: string
          created_at?: string | null
          edited_at?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          listing_id?: string | null
          listing_type?: string | null
          mentions?: NonNullable<Json>
          parent_id?: string | null
          phone_visibility?: string | null
          pinned_at?: string | null
          post_id: string
          shared_phone?: string | null
        }
        Update: {
          author_avatar?: string | null
          author_name?: string
          author_user_id?: string | null
          body?: string
          created_at?: string | null
          edited_at?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          listing_id?: string | null
          listing_type?: string | null
          mentions?: NonNullable<Json>
          parent_id?: string | null
          phone_visibility?: string | null
          pinned_at?: string | null
          post_id?: string
          shared_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      post_saves: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_saves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_payments: {
        Row: {
          amount: number
          created_at: string | null
          entity_id: string
          entity_type: string
          id: string
          plan: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          status: string
          user_id: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          entity_id: string
          entity_type: string
          id?: string
          plan: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string
          user_id: string
          valid_until?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          plan?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string
          user_id?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_deletion_requests: {
        Row: {
          created_at: string
          id: string
          prev_visibility: Json | null
          purge_lease_until: string | null
          reason: string | null
          status: string
          target_id: string | null
          target_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          prev_visibility?: Json | null
          purge_lease_until?: string | null
          reason?: string | null
          status?: string
          target_id?: string | null
          target_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          prev_visibility?: Json | null
          purge_lease_until?: string | null
          reason?: string | null
          status?: string
          target_id?: string | null
          target_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_deletion_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_counters: {
        Row: {
          amount: number
          by_role: string | null
          by_user_id: string | null
          created_at: string
          id: string
          message: string
          proposal_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          by_role?: string | null
          by_user_id?: string | null
          created_at?: string
          id?: string
          message?: string
          proposal_id: string
        }
        Update: {
          amount?: number
          by_role?: string | null
          by_user_id?: string | null
          created_at?: string
          id?: string
          message?: string
          proposal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_counters_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          broadcast_to_metoo: boolean
          created_at: string | null
          eta: string | null
          id: string
          is_boosted: boolean | null
          message: string | null
          price: number
          request_id: string | null
          responder_avatar: string | null
          responder_entity_id: string | null
          responder_name: string | null
          responder_tagline: string | null
          responder_type: string | null
          responder_user_id: string | null
          status: Database["public"]["Enums"]["proposal_status"] | null
        }
        ComputedFields: never
        Insert: {
          broadcast_to_metoo?: boolean
          created_at?: string | null
          eta?: string | null
          id?: string
          is_boosted?: boolean | null
          message?: string | null
          price: number
          request_id?: string | null
          responder_avatar?: string | null
          responder_entity_id?: string | null
          responder_name?: string | null
          responder_tagline?: string | null
          responder_type?: string | null
          responder_user_id?: string | null
          status?: Database["public"]["Enums"]["proposal_status"] | null
        }
        Update: {
          broadcast_to_metoo?: boolean
          created_at?: string | null
          eta?: string | null
          id?: string
          is_boosted?: boolean | null
          message?: string | null
          price?: number
          request_id?: string | null
          responder_avatar?: string | null
          responder_entity_id?: string | null
          responder_name?: string | null
          responder_tagline?: string | null
          responder_type?: string | null
          responder_user_id?: string | null
          status?: Database["public"]["Enums"]["proposal_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_responder_user_id_fkey"
            columns: ["responder_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_live_spots: {
        Row: {
          consented_at: string | null
          enabled: boolean
          geom: unknown
          in_home_zone: boolean
          lat: number | null
          lng: number | null
          provider_id: string
          spot_at: string | null
          updated_at: string
        }
        Insert: {
          consented_at?: string | null
          enabled?: boolean
          geom?: unknown
          in_home_zone?: boolean
          lat?: number | null
          lng?: number | null
          provider_id: string
          spot_at?: string | null
          updated_at?: string
        }
        Update: {
          consented_at?: string | null
          enabled?: boolean
          geom?: unknown
          in_home_zone?: boolean
          lat?: number | null
          lng?: number | null
          provider_id?: string
          spot_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      provider_packages: {
        Row: {
          created_at: string | null
          description: string
          duration: string
          id: string
          instant_book: boolean | null
          name: string
          price: number
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string
          duration?: string
          id?: string
          instant_book?: boolean | null
          name: string
          price: number
          provider_id: string
        }
        Update: {
          created_at?: string | null
          description?: string
          duration?: string
          id?: string
          instant_book?: boolean | null
          name?: string
          price?: number
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_packages_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_view_logs: {
        Row: {
          id: string
          provider_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          provider_id: string
          viewed_at?: string
        }
        Update: {
          id?: string
          provider_id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      providers: {
        Row: {
          availability_note: string | null
          available_until: string | null
          avatar: string | null
          bio: string | null
          bookings_enabled: boolean | null
          enabled_features: string[] | null
          features_configured: boolean
          boost_reminder_sent: boolean
          category_id: string | null
          category_name: string | null
          created_at: string | null
          deleted_at: string | null
          deposit_percent: number
          disabled_at: string | null
          display_name: string
          email: string | null
          geom: unknown
          has_upi: boolean
          id: string
          is_available_now: boolean | null
          is_new: boolean | null
          is_open_now: boolean | null
          is_verified: boolean | null
          jobs_done: number | null
          lat: number | null
          lead_credits: number
          lng: number | null
          location_public: boolean | null
          owner_enabled: boolean
          package_key: string | null
          payment_timing: string
          phone: string | null
          rating_avg: number | null
          rating_count: number | null
          rejection_reason: string | null
          response_time: string | null
          service_radius_km: number | null
          show_email_publicly: boolean | null
          show_phone_publicly: boolean | null
          skills: string[] | null
          starting_price: number | null
          status: Database["public"]["Enums"]["entity_status"] | null
          sub_category: string | null
          upi_id: string | null
          upi_qr_url: string | null
          user_id: string | null
          verification_document_url: string | null
          verification_documents: string[]
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          availability_note?: string | null
          available_until?: string | null
          avatar?: string | null
          bio?: string | null
          bookings_enabled?: boolean | null
          enabled_features?: string[] | null
          features_configured?: boolean
          boost_reminder_sent?: boolean
          category_id?: string | null
          category_name?: string | null
          created_at?: string | null
          deleted_at?: string | null
          deposit_percent?: number
          disabled_at?: string | null
          display_name: string
          email?: string | null
          geom?: unknown
          has_upi?: boolean
          id?: string
          is_available_now?: boolean | null
          is_new?: boolean | null
          is_open_now?: boolean | null
          is_verified?: boolean | null
          jobs_done?: number | null
          lat?: number | null
          lead_credits?: number
          lng?: number | null
          location_public?: boolean | null
          owner_enabled?: boolean
          package_key?: string | null
          payment_timing?: string
          phone?: string | null
          rating_avg?: number | null
          rating_count?: number | null
          rejection_reason?: string | null
          response_time?: string | null
          service_radius_km?: number | null
          show_email_publicly?: boolean | null
          show_phone_publicly?: boolean | null
          skills?: string[] | null
          starting_price?: number | null
          status?: Database["public"]["Enums"]["entity_status"] | null
          sub_category?: string | null
          upi_id?: string | null
          upi_qr_url?: string | null
          user_id?: string | null
          verification_document_url?: string | null
          verification_documents?: string[]
          verification_reason?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
          view_count?: number | null
        }
        Update: {
          availability_note?: string | null
          available_until?: string | null
          avatar?: string | null
          bio?: string | null
          bookings_enabled?: boolean | null
          enabled_features?: string[] | null
          features_configured?: boolean
          boost_reminder_sent?: boolean
          category_id?: string | null
          category_name?: string | null
          created_at?: string | null
          deleted_at?: string | null
          deposit_percent?: number
          disabled_at?: string | null
          display_name?: string
          email?: string | null
          geom?: unknown
          has_upi?: boolean
          id?: string
          is_available_now?: boolean | null
          is_new?: boolean | null
          is_open_now?: boolean | null
          is_verified?: boolean | null
          jobs_done?: number | null
          lat?: number | null
          lead_credits?: number
          lng?: number | null
          location_public?: boolean | null
          owner_enabled?: boolean
          package_key?: string | null
          payment_timing?: string
          phone?: string | null
          rating_avg?: number | null
          rating_count?: number | null
          rejection_reason?: string | null
          response_time?: string | null
          service_radius_km?: number | null
          show_email_publicly?: boolean | null
          show_phone_publicly?: boolean | null
          skills?: string[] | null
          starting_price?: number | null
          status?: Database["public"]["Enums"]["entity_status"] | null
          sub_category?: string | null
          upi_id?: string | null
          upi_qr_url?: string | null
          user_id?: string | null
          verification_document_url?: string | null
          verification_documents?: string[]
          verification_reason?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string | null
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "providers_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "providers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string | null
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string | null
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      qna_upvotes: {
        Row: {
          created_at: string | null
          id: string
          qna_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          qna_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          qna_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qna_upvotes_qna_id_fkey"
            columns: ["qna_id"]
            isOneToOne: false
            referencedRelation: "business_qna"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qna_upvotes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_settings: {
        Row: {
          avg_service_min: number
          business_id: string
          is_open: boolean
          last_activity_at: string | null
          line_changed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_service_min?: number
          business_id: string
          is_open?: boolean
          last_activity_at?: string | null
          line_changed_at?: string | null
          updated_at?: string
        }
        Update: {
          avg_service_min?: number
          business_id?: string
          is_open?: boolean
          last_activity_at?: string | null
          line_changed_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_settings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_tokens: {
        Row: {
          arrived_at: string | null
          business_date: string
          business_id: string
          closed_reason: string | null
          created_at: string
          customer_name: string
          customer_user_id: string | null
          day_no: number
          id: string
          party_size: string
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          status: string
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          business_date?: string
          business_id: string
          closed_reason?: string | null
          created_at?: string
          customer_name?: string
          customer_user_id?: string | null
          day_no?: number
          id?: string
          party_size?: string
          payment_amount?: number | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          status?: string
        }
        Update: {
          arrived_at?: string | null
          business_date?: string
          business_id?: string
          closed_reason?: string | null
          created_at?: string
          customer_name?: string
          customer_user_id?: string | null
          day_no?: number
          id?: string
          party_size?: string
          payment_amount?: number | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_tokens_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_tokens_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ratings: {
        Row: {
          agreement_id: string | null
          comment: string | null
          created_at: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          is_verified_booking: boolean
          owner_reply: string | null
          owner_reply_at: string | null
          ratee_id: string
          ratee_type: string
          rater_user_id: string | null
          rating: number
          tip: number | null
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          comment?: string | null
          created_at?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          is_verified_booking?: boolean
          owner_reply?: string | null
          owner_reply_at?: string | null
          ratee_id: string
          ratee_type: string
          rater_user_id?: string | null
          rating: number
          tip?: number | null
        }
        Update: {
          agreement_id?: string | null
          comment?: string | null
          created_at?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          is_verified_booking?: boolean
          owner_reply?: string | null
          owner_reply_at?: string | null
          ratee_id?: string
          ratee_type?: string
          rater_user_id?: string | null
          rating?: number
          tip?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ratings_rater_user_id_fkey"
            columns: ["rater_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string | null
          details: string | null
          id: string
          reason: string
          reporter_user_id: string | null
          status: string
          target_id: string
          target_name: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          details?: string | null
          id?: string
          reason: string
          reporter_user_id?: string | null
          status?: string
          target_id: string
          target_name: string
          target_type: string
        }
        Update: {
          created_at?: string | null
          details?: string | null
          id?: string
          reason?: string
          reporter_user_id?: string | null
          status?: string
          target_id?: string
          target_name?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_reporter_user_id_fkey"
            columns: ["reporter_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      request_me_toos: {
        Row: {
          created_at: string | null
          delivery_address: string | null
          notes: string | null
          quantity: number
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          delivery_address?: string | null
          notes?: string | null
          quantity?: number
          request_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          delivery_address?: string | null
          notes?: string | null
          quantity?: number
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_me_toos_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_me_toos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          area: string | null
          budget_max: number | null
          budget_min: number | null
          bulk_price_per_unit: number | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          deadline: string | null
          description: string | null
          expires_at: string | null
          expires_in_hrs: number | null
          fulfillment_type: string | null
          geom: unknown
          group_agreement_id: string | null
          group_buy_target: number | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          is_anonymous: boolean | null
          is_boosted: boolean | null
          is_group_buy: boolean | null
          is_recurring: boolean | null
          is_urgent: boolean | null
          lat: number | null
          lng: number | null
          me_too_count: number | null
          photos: string[] | null
          proposal_count: number
          radius_km: number | null
          requester_user_id: string | null
          status: Database["public"]["Enums"]["request_status"] | null
          sub_category: string | null
          title: string
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          budget_max?: number | null
          budget_min?: number | null
          bulk_price_per_unit?: number | null
          category_id?: string | null
          category_name?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          expires_at?: string | null
          expires_in_hrs?: number | null
          fulfillment_type?: string | null
          geom?: unknown
          group_agreement_id?: string | null
          group_buy_target?: number | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          is_anonymous?: boolean | null
          is_boosted?: boolean | null
          is_group_buy?: boolean | null
          is_recurring?: boolean | null
          is_urgent?: boolean | null
          lat?: number | null
          lng?: number | null
          me_too_count?: number | null
          photos?: string[] | null
          proposal_count?: number
          radius_km?: number | null
          requester_user_id?: string | null
          status?: Database["public"]["Enums"]["request_status"] | null
          sub_category?: string | null
          title: string
          view_count?: number | null
        }
        Update: {
          area?: string | null
          budget_max?: number | null
          budget_min?: number | null
          bulk_price_per_unit?: number | null
          category_id?: string | null
          category_name?: string | null
          created_at?: string | null
          deadline?: string | null
          description?: string | null
          expires_at?: string | null
          expires_in_hrs?: number | null
          fulfillment_type?: string | null
          geom?: unknown
          group_agreement_id?: string | null
          group_buy_target?: number | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          is_anonymous?: boolean | null
          is_boosted?: boolean | null
          is_group_buy?: boolean | null
          is_recurring?: boolean | null
          is_urgent?: boolean | null
          lat?: number | null
          lng?: number | null
          me_too_count?: number | null
          photos?: string[] | null
          proposal_count?: number
          radius_km?: number | null
          requester_user_id?: string | null
          status?: Database["public"]["Enums"]["request_status"] | null
          sub_category?: string | null
          title?: string
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "requests_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_searches: {
        Row: {
          created_at: string | null
          id: string
          lat: number | null
          lng: number | null
          query: string
          radius_km: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          query: string
          radius_km?: number
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          query?: string
          radius_km?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_searches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      settlements: {
        Row: {
          agreement_id: string
          amount: number
          created_at: string | null
          id: string
          mode: string
          note: string
          tip: number | null
          user_id: string
          with_user_id: string
        }
        ComputedFields: never
        Insert: {
          agreement_id: string
          amount?: number
          created_at?: string | null
          id?: string
          mode?: string
          note?: string
          tip?: number | null
          user_id: string
          with_user_id: string
        }
        Update: {
          agreement_id?: string
          amount?: number
          created_at?: string | null
          id?: string
          mode?: string
          note?: string
          tip?: number | null
          user_id?: string
          with_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "settlements_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "settlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "settlements_with_user_id_fkey"
            columns: ["with_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      societies: {
        Row: {
          address: string
          admin_user_id: string | null
          city: string
          created_at: string | null
          id: string
          join_code: string
          lat: number | null
          lng: number | null
          name: string
          pincode: string
          unit_count: number | null
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          address?: string
          admin_user_id?: string | null
          city?: string
          created_at?: string | null
          id?: string
          join_code?: string
          lat?: number | null
          lng?: number | null
          name: string
          pincode?: string
          unit_count?: number | null
          verified?: boolean | null
        }
        Update: {
          address?: string
          admin_user_id?: string | null
          city?: string
          created_at?: string | null
          id?: string
          join_code?: string
          lat?: number | null
          lng?: number | null
          name?: string
          pincode?: string
          unit_count?: number | null
          verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "societies_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      society_members: {
        Row: {
          approved: boolean | null
          id: string
          joined_at: string | null
          role: string
          society_id: string
          unit_number: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean | null
          id?: string
          joined_at?: string | null
          role?: string
          society_id: string
          unit_number?: string
          user_id: string
        }
        Update: {
          approved?: boolean | null
          id?: string
          joined_at?: string | null
          role?: string
          society_id?: string
          unit_number?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "society_members_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "society_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      spatial_ref_sys: {
        Row: {
          auth_name: string | null
          auth_srid: number | null
          proj4text: string | null
          srid: number
          srtext: string | null
        }
        ComputedFields: never
        Insert: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid: number
          srtext?: string | null
        }
        Update: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid?: number
          srtext?: string | null
        }
        Relationships: []
      }
      stories: {
        Row: {
          allowed_user_ids: string[] | null
          author_avatar: string
          author_name: string
          caption: string
          created_at: string | null
          cta: string
          expires_at: string
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hidden_user_ids: string[] | null
          id: string
          image_url: string
          is_highlighted: boolean
          lat: number | null
          lng: number | null
          owner_id: string
          owner_type: string
          user_id: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          allowed_user_ids?: string[] | null
          author_avatar?: string
          author_name: string
          caption?: string
          created_at?: string | null
          cta?: string
          expires_at: string
          geom?: unknown
          hidden_at?: string | null
          hidden_reason?: string | null
          hidden_user_ids?: string[] | null
          id?: string
          image_url: string
          is_highlighted?: boolean
          lat?: number | null
          lng?: number | null
          owner_id: string
          owner_type: string
          user_id?: string | null
          visibility?: string
        }
        Update: {
          allowed_user_ids?: string[] | null
          author_avatar?: string
          author_name?: string
          caption?: string
          created_at?: string | null
          cta?: string
          expires_at?: string
          geom?: unknown
          hidden_at?: string | null
          hidden_reason?: string | null
          hidden_user_ids?: string[] | null
          id?: string
          image_url?: string
          is_highlighted?: boolean
          lat?: number | null
          lng?: number | null
          owner_id?: string
          owner_type?: string
          user_id?: string | null
          visibility?: string
        }
        Relationships: []
      }
      story_mutes: {
        Row: {
          created_at: string
          owner_id: string
          owner_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          owner_id: string
          owner_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          owner_id?: string
          owner_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_mutes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      story_audiences: {
        Row: {
          allowed_user_ids: string[]
          hidden_user_ids: string[]
          owner_id: string
          owner_type: string
          story_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          allowed_user_ids?: string[]
          hidden_user_ids?: string[]
          owner_id: string
          owner_type: string
          story_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          allowed_user_ids?: string[]
          hidden_user_ids?: string[]
          owner_id?: string
          owner_type?: string
          story_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      story_views: {
        Row: {
          created_at: string
          id: string
          reaction: string | null
          story_id: string
          viewer_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reaction?: string | null
          story_id: string
          viewer_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reaction?: string | null
          story_id?: string
          viewer_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_views_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_views_viewer_user_id_fkey"
            columns: ["viewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_logs: {
        Row: {
          created_at: string | null
          id: string
          log_date: string
          note: string | null
          status: string
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          log_date?: string
          note?: string | null
          status?: string
          subscription_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          log_date?: string
          note?: string | null
          status?: string
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_logs_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          created_at: string | null
          description: string
          frequency: string
          id: string
          next_due: string | null
          price_per_period: number
          provider_avatar: string
          provider_name: string
          provider_user_id: string
          requester_user_id: string
          start_date: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string
          frequency?: string
          id?: string
          next_due?: string | null
          price_per_period?: number
          provider_avatar?: string
          provider_name?: string
          provider_user_id: string
          requester_user_id: string
          start_date?: string
          status?: string
          title: string
        }
        Update: {
          created_at?: string | null
          description?: string
          frequency?: string
          id?: string
          next_due?: string | null
          price_per_period?: number
          provider_avatar?: string
          provider_name?: string
          provider_user_id?: string
          requester_user_id?: string
          start_date?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_provider_user_id_fkey"
            columns: ["provider_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          category: string
          created_at: string | null
          email: string
          id: string
          message: string
          status: string
          subject: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string | null
          email: string
          id?: string
          message: string
          status?: string
          subject: string
          user_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string | null
          email?: string
          id?: string
          message?: string
          status?: string
          subject?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      switch_pin_attempts: {
        Row: {
          fail_count: number
          last_attempt_at: string
          locked_until: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
          user_id: string
        }
        Update: {
          fail_count?: number
          last_attempt_at?: string
          locked_until?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "switch_pin_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      terms_acceptances: {
        Row: {
          acceptance_method: string | null
          accepted_at: string
          id: string
          login_attempt_id: string | null
          user_agent: string | null
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          acceptance_method?: string | null
          accepted_at?: string
          id?: string
          login_attempt_id?: string | null
          user_agent?: string | null
          user_id: string
          version: string
        }
        Update: {
          acceptance_method?: string | null
          accepted_at?: string
          id?: string
          login_attempt_id?: string | null
          user_agent?: string | null
          user_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "terms_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_tokens: {
        Row: {
          agreement_id: string | null
          appointment_id: string | null
          created_at: string | null
          expires_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          appointment_id?: string | null
          created_at?: string | null
          expires_at: string
          id?: string
        }
        Update: {
          agreement_id?: string | null
          appointment_id?: string | null
          created_at?: string | null
          expires_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracking_tokens_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracking_tokens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracking_tokens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "customer_unified_activity"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_user_id: string
          blocker_user_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_user_id: string
          blocker_user_id: string
          created_at?: string
        }
        Update: {
          blocked_user_id?: string
          blocker_user_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_user_id_fkey"
            columns: ["blocked_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_user_id_fkey"
            columns: ["blocker_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_list_items: {
        Row: {
          created_at: string | null
          id: string
          list_id: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          list_id: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string | null
          id?: string
          list_id?: string
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "user_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      user_lists: {
        Row: {
          created_at: string | null
          emoji: string
          id: string
          name: string
          shared: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          emoji?: string
          id?: string
          name: string
          shared?: boolean | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          emoji?: string
          id?: string
          name?: string
          shared?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_lists_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_saved_coupons: {
        Row: {
          created_at: string | null
          id: string
          offer_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          offer_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          offer_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_saved_coupons_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_saved_coupons_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_stamps: {
        Row: {
          card_id: string
          id: string
          stamps: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          id?: string
          stamps?: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          card_id?: string
          id?: string
          stamps?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_stamps_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "loyalty_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_stamps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          admin_login_id: string | null
          alias: string | null
          area: string | null
          avatar: string | null
          business_password_hash: string | null
          business_recovery_answer_hash: string | null
          business_recovery_question_id: string | null
          business_recovery_question_text: string | null
          city: string | null
          created_at: string | null
          customer_deleted_at: string | null
          customer_enabled: boolean
          email: string | null
          id: string
          interest_category_ids: string[] | null
          language: string | null
          lat: number | null
          lng: number | null
          location_public: boolean | null
          name: string
          notif_nearby_alerts: boolean
          notif_nearby_requests: boolean
          notif_new_business: boolean
          notif_offers: boolean
          notif_quiet_hours: boolean
          notif_digest_push: boolean
          notif_silent: boolean
          notification_radius_km: number | null
          onboarding_completed_at: string | null
          phone: string | null
          provider_password_hash: string | null
          provider_recovery_answer_hash: string | null
          provider_recovery_question_id: string | null
          provider_recovery_question_text: string | null
          rating_avg: number | null
          rating_count: number | null
          roles: string[]
          show_asks_publicly: boolean | null
          show_badges_publicly: boolean | null
          show_city_publicly: boolean | null
          show_email_publicly: boolean | null
          show_name_publicly: boolean | null
          show_phone_publicly: boolean | null
          show_posts_publicly: boolean | null
          show_rating_publicly: boolean | null
          society_id: string | null
          switch_pin_hash: string | null
          terms_accepted_at: string | null
          terms_accepted_version: string | null
          timezone: string | null
          unit_number: string | null
          whatsapp: string | null
          show_whatsapp_publicly: boolean
        }
        ComputedFields: never
        Insert: {
          admin_login_id?: string | null
          alias?: string | null
          area?: string | null
          avatar?: string | null
          business_password_hash?: string | null
          business_recovery_answer_hash?: string | null
          business_recovery_question_id?: string | null
          business_recovery_question_text?: string | null
          city?: string | null
          created_at?: string | null
          customer_deleted_at?: string | null
          customer_enabled?: boolean
          email?: string | null
          id: string
          interest_category_ids?: string[] | null
          language?: string | null
          lat?: number | null
          lng?: number | null
          location_public?: boolean | null
          name: string
          notif_nearby_alerts?: boolean
          notif_nearby_requests?: boolean
          notif_new_business?: boolean
          notif_offers?: boolean
          notif_quiet_hours?: boolean
          notif_digest_push?: boolean
          notif_silent?: boolean
          notification_radius_km?: number | null
          onboarding_completed_at?: string | null
          phone?: string | null
          provider_password_hash?: string | null
          provider_recovery_answer_hash?: string | null
          provider_recovery_question_id?: string | null
          provider_recovery_question_text?: string | null
          rating_avg?: number | null
          rating_count?: number | null
          roles?: string[]
          show_asks_publicly?: boolean | null
          show_badges_publicly?: boolean | null
          show_city_publicly?: boolean | null
          show_email_publicly?: boolean | null
          show_name_publicly?: boolean | null
          show_phone_publicly?: boolean | null
          show_posts_publicly?: boolean | null
          show_rating_publicly?: boolean | null
          society_id?: string | null
          switch_pin_hash?: string | null
          terms_accepted_at?: string | null
          terms_accepted_version?: string | null
          timezone?: string | null
          unit_number?: string | null
          whatsapp?: string | null
          show_whatsapp_publicly?: boolean
        }
        Update: {
          admin_login_id?: string | null
          alias?: string | null
          area?: string | null
          avatar?: string | null
          business_password_hash?: string | null
          business_recovery_answer_hash?: string | null
          business_recovery_question_id?: string | null
          business_recovery_question_text?: string | null
          city?: string | null
          created_at?: string | null
          customer_deleted_at?: string | null
          customer_enabled?: boolean
          email?: string | null
          id?: string
          interest_category_ids?: string[] | null
          language?: string | null
          lat?: number | null
          lng?: number | null
          location_public?: boolean | null
          name?: string
          notif_nearby_alerts?: boolean
          notif_nearby_requests?: boolean
          notif_new_business?: boolean
          notif_offers?: boolean
          notif_quiet_hours?: boolean
          notif_digest_push?: boolean
          notif_silent?: boolean
          notification_radius_km?: number | null
          onboarding_completed_at?: string | null
          phone?: string | null
          provider_password_hash?: string | null
          provider_recovery_answer_hash?: string | null
          provider_recovery_question_id?: string | null
          provider_recovery_question_text?: string | null
          rating_avg?: number | null
          rating_count?: number | null
          roles?: string[]
          show_asks_publicly?: boolean | null
          show_badges_publicly?: boolean | null
          show_city_publicly?: boolean | null
          show_email_publicly?: boolean | null
          show_name_publicly?: boolean | null
          show_phone_publicly?: boolean | null
          show_posts_publicly?: boolean | null
          show_rating_publicly?: boolean | null
          society_id?: string | null
          switch_pin_hash?: string | null
          terms_accepted_at?: string | null
          terms_accepted_version?: string | null
          timezone?: string | null
          unit_number?: string | null
          whatsapp?: string | null
          show_whatsapp_publicly?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "users_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_plan_settings: {
        Row: {
          enabled: boolean
          note: string | null
          target_id: string
          target_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          note?: string | null
          target_id: string
          target_type: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          note?: string | null
          target_id?: string
          target_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      visit_plans: {
        Row: {
          cancelled_by: string | null
          created_at: string
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          end_date: string | null
          generated_through: string | null
          id: string
          notes: string | null
          paused_by: string | null
          price_per_visit: number | null
          responded_at: string | null
          response_note: string | null
          service_id: string | null
          service_name: string | null
          start_date: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_type: string
          updated_at: string
          visit_time: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          cancelled_by?: string | null
          created_at?: string
          customer_avatar?: string | null
          customer_name?: string | null
          customer_user_id: string
          end_date?: string | null
          generated_through?: string | null
          id?: string
          notes?: string | null
          paused_by?: string | null
          price_per_visit?: number | null
          responded_at?: string | null
          response_note?: string | null
          service_id?: string | null
          service_name?: string | null
          start_date: string
          status?: string
          target_avatar?: string | null
          target_id: string
          target_name?: string | null
          target_owner_user_id: string
          target_type: string
          updated_at?: string
          visit_time: string
          weekdays: number[]
        }
        Update: {
          cancelled_by?: string | null
          created_at?: string
          customer_avatar?: string | null
          customer_name?: string | null
          customer_user_id?: string
          end_date?: string | null
          generated_through?: string | null
          id?: string
          notes?: string | null
          paused_by?: string | null
          price_per_visit?: number | null
          responded_at?: string | null
          response_note?: string | null
          service_id?: string | null
          service_name?: string | null
          start_date?: string
          status?: string
          target_avatar?: string | null
          target_id?: string
          target_name?: string | null
          target_owner_user_id?: string
          target_type?: string
          updated_at?: string
          visit_time?: string
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "visit_plans_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      vouches: {
        Row: {
          created_at: string | null
          from_user_id: string
          id: string
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          from_user_id: string
          id?: string
          provider_id: string
        }
        Update: {
          created_at?: string | null
          from_user_id?: string
          id?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vouches_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vouches_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      customer_unified_activity: {
        Row: {
          activity_kind: string | null
          created_at: string | null
          customer_user_id: string | null
          id: string | null
          items: Json | null
          payment_status: string | null
          scheduled_for: string | null
          status: string | null
          target_id: string | null
          target_type: string | null
          total_amount: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "appointments_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      geography_columns: {
        Row: {
          coord_dimension: number | null
          f_geography_column: unknown
          f_table_catalog: unknown
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      geometry_columns: {
        Row: {
          coord_dimension: number | null
          f_geometry_column: unknown
          f_table_catalog: string | null
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Update: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      ai_admin: { Args: { p_config?: Json }; Returns: Json }
      ai_history_sync: { Args: { p_scope: string; p_turns?: Json }; Returns: Json }
      ai_catalog_preview: { Args: { p_kind: string; p_target: string; p_items: Json }; Returns: Json }
      ai_catalog_confirm: { Args: { p_ticket: string }; Returns: number }
      ai_catalog_allowed: { Args: { p_kind: string; p_target: string }; Returns: boolean }
      ai_start: { Args: { p_account: string; p_mode: string; p_photos: boolean; p_target: string | null }; Returns: string | null }
      ai_finish: { Args: { p_ticket: string; p_ok: boolean }; Returns: undefined }
      ai_reserve: { Args: { p_account: string }; Returns: string | null }
      ai_meter: { Args: { p_ticket: string; p_input: number; p_output: number }; Returns: undefined }
      _award_leaderboard_points: {
        Args: { p_points: number; p_user_id: string }
        Returns: undefined
      }
      _bulk_deal_close_internal: {
        Args: { p_deal_id: string; p_outcome?: string; p_trigger: string }
        Returns: undefined
      }
      _normalize_recovery_answer: {
        Args: { p_answer: string }
        Returns: string
      }
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string }
        Returns: undefined
      }
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown }
        Returns: unknown
      }
      _postgis_pgsql_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _postgis_scripts_pgsql_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown }
        Returns: number
      }
      _postgis_stats: {
        Args: { ""?: string; att_name: string; tbl: unknown }
        Returns: string
      }
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      _st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_sortablehash: { Args: { geom: unknown }; Returns: number }
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_voronoi: {
        Args: {
          clip?: unknown
          g1: unknown
          return_polygons?: boolean
          tolerance?: number
        }
        Returns: unknown
      }
      _st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _user_blocks_exists: {
        Args: { p_a: string; p_b: string }
        Returns: boolean
      }
      _validate_recovery_question: {
        Args: { p_kind: string; p_question_id: string; p_question_text: string }
        Returns: undefined
      }
      _verify_entity_password: {
        Args: { p_kind: string; p_owner_user_id: string; p_password: string }
        Returns: boolean
      }
      _verify_entity_recovery_answer: {
        Args: { p_answer: string; p_kind: string; p_owner_user_id: string }
        Returns: boolean
      }
      accept_delivery_batch: {
        Args: { p_batch_id: string; p_stop_order?: string[] }
        Returns: {
          accepted_at: string | null
          accuracy: number | null
          agent_user_id: string
          business_id: string
          completed_at: string | null
          created_at: string
          heading: number | null
          id: string
          lat: number | null
          lng: number | null
          position_at: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "delivery_batches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      accept_proposal: { Args: { p_proposal_id: string }; Returns: string }
      accept_proposal_at_price: {
        Args: { p_final_price: number; p_proposal_id: string }
        Returns: string
      }
      accept_proposal_counter: {
        Args: { p_counter_id: string; p_proposal_id: string }
        Returns: string
      }
      addauth: { Args: { "": string }; Returns: boolean }
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              new_dim: number
              new_srid_in: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
      admin_cancel_request: { Args: { p_id: string }; Returns: undefined }
      admin_delete_comment: { Args: { p_id: string }; Returns: undefined }
      admin_delete_post: { Args: { p_id: string }; Returns: undefined }
      admin_delivery_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_moderation_remove: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: undefined
      }
      admin_moderation_restore: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: undefined
      }
      admin_approve_relocation: {
        Args: { p_business_id: string }
        Returns: undefined
      }
      admin_pending_relocations: {
        Args: Record<PropertyKey, never>
        Returns: {
          address_line1: string | null
          business_id: string
          business_name: string
          city: string | null
          lat: number | null
          lng: number | null
          pending_lat: number
          pending_lng: number
          requested_at: string
        }[]
      }
      admin_recent_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          alias: string | null
          area: string | null
          avatar: string | null
          city: string | null
          created_at: string | null
          customer_deleted_at: string | null
          customer_enabled: boolean
          email: string | null
          id: string
          interest_category_ids: string[] | null
          language: string | null
          lat: number | null
          lng: number | null
          location_public: boolean | null
          name: string
          notif_nearby_alerts: boolean
          notif_nearby_requests: boolean
          notif_new_business: boolean
          notif_offers: boolean
          notif_quiet_hours: boolean
          notif_silent: boolean
          notification_radius_km: number | null
          onboarding_completed_at: string | null
          phone: string | null
          rating_avg: number | null
          rating_count: number | null
          roles: string[]
          show_asks_publicly: boolean | null
          show_badges_publicly: boolean | null
          show_city_publicly: boolean | null
          show_email_publicly: boolean | null
          show_name_publicly: boolean | null
          show_phone_publicly: boolean | null
          show_posts_publicly: boolean | null
          show_rating_publicly: boolean | null
          show_whatsapp_publicly: boolean
          society_id: string | null
          terms_accepted_at: string | null
          terms_accepted_version: string | null
          timezone: string | null
          unit_number: string | null
          whatsapp: string | null
        }[]
      }
      admin_reject_relocation: {
        Args: { p_business_id: string }
        Returns: undefined
      }
      admin_resolve_agreement_dispute: {
        Args: { p_id: string; p_resolution: string }
        Returns: undefined
      }
      admin_search_users: {
        Args: { term: string }
        Returns: {
          alias: string | null
          area: string | null
          avatar: string | null
          city: string | null
          created_at: string | null
          customer_deleted_at: string | null
          customer_enabled: boolean
          email: string | null
          id: string
          interest_category_ids: string[] | null
          language: string | null
          lat: number | null
          lng: number | null
          location_public: boolean | null
          name: string
          notif_nearby_alerts: boolean
          notif_nearby_requests: boolean
          notif_new_business: boolean
          notif_offers: boolean
          notif_quiet_hours: boolean
          notif_silent: boolean
          notification_radius_km: number | null
          onboarding_completed_at: string | null
          phone: string | null
          rating_avg: number | null
          rating_count: number | null
          roles: string[]
          show_asks_publicly: boolean | null
          show_badges_publicly: boolean | null
          show_city_publicly: boolean | null
          show_email_publicly: boolean | null
          show_name_publicly: boolean | null
          show_phone_publicly: boolean | null
          show_posts_publicly: boolean | null
          show_rating_publicly: boolean | null
          show_whatsapp_publicly: boolean
          society_id: string | null
          terms_accepted_at: string | null
          terms_accepted_version: string | null
          timezone: string | null
          unit_number: string | null
          whatsapp: string | null
        }[]
      }
      admin_suspend_user: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_unsuspend_user: { Args: { p_user_id: string }; Returns: undefined }
      agreement_cancel: { Args: { p_id: string }; Returns: undefined }
      agreement_claim_payment: {
        Args: {
          p_amount?: number
          p_id: string
          p_method: string
          p_reference?: string
        }
        Returns: undefined
      }
      agreement_complete: { Args: { p_id: string }; Returns: undefined }
      agreement_confirm: {
        Args: { p_id: string }
        Returns: {
          agreed_price: number
          created_at: string | null
          dispute_reason: string | null
          id: string
          live_status: string | null
          payment_amount: number | null
          payment_method: string | null
          payment_mode: string | null
          payment_reference: string | null
          payment_status: string
          proposal_id: string | null
          provider_lat: number | null
          provider_lng: number | null
          request_id: string | null
          request_title: string | null
          requester_confirmed: boolean | null
          requester_user_id: string | null
          responder_confirmed: boolean | null
          responder_entity_id: string | null
          responder_type: string | null
          responder_user_id: string | null
          scheduled_for: string | null
          status: Database["public"]["Enums"]["agreement_status"] | null
          terms: string | null
          tracking_token: string | null
        }
        SetofOptions: {
          from: "*"
          to: "agreements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agreement_confirm_payment: { Args: { p_id: string }; Returns: undefined }
      agreement_create_tracking_token: {
        Args: { p_id: string }
        Returns: string
      }
      agreement_dispute: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      agreement_reject_payment: { Args: { p_id: string }; Returns: undefined }
      agreement_start_work: { Args: { p_id: string }; Returns: undefined }
      agreement_submit_review: { Args: { p_id: string }; Returns: undefined }
      agreement_update_live_status: {
        Args: { p_id: string; p_lat?: number; p_lng?: number; p_status: string }
        Returns: {
          agreed_price: number
          created_at: string | null
          dispute_reason: string | null
          id: string
          live_status: string | null
          payment_amount: number | null
          payment_method: string | null
          payment_mode: string | null
          payment_reference: string | null
          payment_status: string
          proposal_id: string | null
          provider_lat: number | null
          provider_lng: number | null
          request_id: string | null
          request_title: string | null
          requester_confirmed: boolean | null
          requester_user_id: string | null
          responder_confirmed: boolean | null
          responder_entity_id: string | null
          responder_type: string | null
          responder_user_id: string | null
          scheduled_for: string | null
          status: Database["public"]["Enums"]["agreement_status"] | null
          terms: string | null
          tracking_token: string | null
        }
        SetofOptions: {
          from: "*"
          to: "agreements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      aliases_available: {
        Args: { p_aliases: string[] }
        Returns: {
          alias: string
          available: boolean
        }[]
      }
      analytics_actor_role: {
        Args: { p_seller_id: string; p_seller_type: string }
        Returns: string
      }
      analytics_minutes_since: { Args: { p_from: string }; Returns: number }
      appointment_accept_with_eta: {
        Args: { p_eta_text: string; p_id: string }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_claim_payment: {
        Args: {
          p_amount?: number
          p_client_claim_id?: string
          p_id: string
          p_method: string
          p_reference?: string
        }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_confirm_payment: {
        Args: { p_id: string }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_create: {
        Args: {
          p_asap?: boolean
          p_date_label: string
          p_delivery_address_line?: string
          p_delivery_lat?: number
          p_delivery_lng?: number
          p_fulfillment_type?: string
          p_items?: Json
          p_notes?: string
          p_package_id?: string
          p_package_name?: string
          p_package_price?: number
          p_party_size?: number
          p_photo_url?: string
          p_requested_delivery_window?: string
          p_scheduled_for: string
          p_target_id: string
          p_target_package_key?: string
          p_target_type: string
          p_time_label: string
        }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_create_tracking_token: {
        Args: { p_appointment_id: string }
        Returns: string
      }
      appointment_create_walk_in: {
        Args: {
          p_customer_name: string
          p_customer_phone: string
          p_date_label: string
          p_items?: Json
          p_package_id?: string
          p_package_name?: string
          p_package_price?: number
          p_party_size?: number
          p_scheduled_for: string
          p_target_id: string
          p_target_package_key?: string
          p_target_type: string
          p_time_label: string
        }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_create_walk_in_payment: {
        Args: {
          p_client_claim_id?: string
          p_items?: Json
          p_method: string
          p_operation?: string
          p_package_name: string
          p_package_price: number
          p_reference?: string
          p_target_id: string
        }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_record_walk_in_payment: {
        Args: {
          p_amount?: number
          p_id: string
          p_method: string
          p_reference?: string
        }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_reject_payment: {
        Args: { p_id: string }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_set_unpaid_amount: {
        Args: { p_amount: number; p_id: string }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_transition: {
        Args: { p_id: string; p_response_note?: string; p_status: string }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      appointment_update_delivery_status: {
        Args: {
          p_delivery_id: string
          p_lat?: number
          p_lng?: number
          p_status: string
        }
        Returns: {
          accuracy: number | null
          agent_user_id: string | null
          appointment_id: string
          arrival_notified_at: string | null
          arrived_at: string | null
          batch_id: string | null
          business_id: string
          cancel_note: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          delivered_at: string | null
          handoff_code: string | null
          handoff_verified: boolean
          heading: number | null
          id: string
          lat: number | null
          live_status: string | null
          lng: number | null
          picked_up_at: string | null
          position_at: string | null
          proof_at: string | null
          proof_note: string | null
          proof_photo_url: string | null
          started_at: string | null
          status: string
          stop_order: number | null
        }
        SetofOptions: {
          from: "*"
          to: "appointment_deliveries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assign_daily_customer_number: {
        Args: {
          p_business_date: string
          p_customer_user_id: string
          p_target_id: string
        }
        Returns: number
      }
      assign_delivery: {
        Args: { p_agent_user_id: string; p_appointment_id: string }
        Returns: {
          accuracy: number | null
          agent_user_id: string | null
          appointment_id: string
          arrival_notified_at: string | null
          arrived_at: string | null
          batch_id: string | null
          business_id: string
          cancel_note: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          delivered_at: string | null
          handoff_code: string | null
          handoff_verified: boolean
          heading: number | null
          id: string
          lat: number | null
          live_status: string | null
          lng: number | null
          picked_up_at: string | null
          position_at: string | null
          proof_at: string | null
          proof_note: string | null
          proof_photo_url: string | null
          started_at: string | null
          status: string
          stop_order: number | null
        }
        SetofOptions: {
          from: "*"
          to: "appointment_deliveries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assign_delivery_batch: {
        Args: { p_agent_user_id: string; p_appointment_ids: string[] }
        Returns: {
          accepted_at: string | null
          accuracy: number | null
          agent_user_id: string
          business_id: string
          completed_at: string | null
          created_at: string
          heading: number | null
          id: string
          lat: number | null
          lng: number | null
          position_at: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "delivery_batches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      auth_user_id_by_phone: { Args: { p_phone: string }; Returns: string }
      bind_native_push_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      booked_slots: {
        Args: { p_target_id: string }
        Returns: {
          package_id: string
          scheduled_for: string
          used_spots: number
        }[]
      }
      bridge_rate_check: {
        Args: {
          p_bucket: string
          p_key_hash: string
          p_limit: number
          p_window: string
        }
        Returns: boolean
      }
      broadcast_new_listing: {
        Args: { p_id: string; p_type: string }
        Returns: number
      }
      broadcast_offer_to_nearby: {
        Args: { p_offer_id: string; p_radius_km?: number }
        Returns: number
      }
      bulk_deal_close: {
        Args: { p_deal_id: string; p_outcome?: string }
        Returns: {
          available_quota: number | null
          business_id: string
          catalog_item_id: string | null
          close_outcome: string | null
          closed_at: string | null
          closes_at: string | null
          created_at: string
          deposit_amount: number | null
          description: string | null
          fulfillment_type: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          image: string | null
          moq: number
          owner_user_id: string
          pledged_quantity: number
          regular_price: number
          status: Database["public"]["Enums"]["entity_status"]
          tiers: NonNullable<Json>
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_delete: { Args: { p_deal_id: string }; Returns: undefined }
      bulk_deal_extend: {
        Args: { p_deal_id: string; p_new_closes_at: string }
        Returns: {
          available_quota: number | null
          business_id: string
          catalog_item_id: string | null
          close_outcome: string | null
          closed_at: string | null
          closes_at: string | null
          created_at: string
          deposit_amount: number | null
          description: string | null
          fulfillment_type: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          image: string | null
          moq: number
          owner_user_id: string
          pledged_quantity: number
          regular_price: number
          status: Database["public"]["Enums"]["entity_status"]
          tiers: NonNullable<Json>
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_pledge_claim_deposit: {
        Args: { p_deal_id: string; p_method: string; p_reference?: string }
        Returns: {
          created_at: string
          deal_id: string
          delivery_address: string | null
          deposit_amount: number | null
          deposit_method: string | null
          deposit_reference: string | null
          deposit_status: string
          id: string
          notes: string | null
          quantity: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deal_pledges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_pledge_confirm_deposit: {
        Args: { p_deal_id: string; p_pledger_user_id: string }
        Returns: {
          created_at: string
          deal_id: string
          delivery_address: string | null
          deposit_amount: number | null
          deposit_method: string | null
          deposit_reference: string | null
          deposit_status: string
          id: string
          notes: string | null
          quantity: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deal_pledges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_pledge_join: {
        Args: {
          p_deal_id: string
          p_delivery_address?: string
          p_notes?: string
          p_quantity?: number
        }
        Returns: {
          available_quota: number | null
          business_id: string
          catalog_item_id: string | null
          close_outcome: string | null
          closed_at: string | null
          closes_at: string | null
          created_at: string
          deposit_amount: number | null
          description: string | null
          fulfillment_type: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          image: string | null
          moq: number
          owner_user_id: string
          pledged_quantity: number
          regular_price: number
          status: Database["public"]["Enums"]["entity_status"]
          tiers: NonNullable<Json>
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_pledge_leave: {
        Args: { p_deal_id: string }
        Returns: {
          available_quota: number | null
          business_id: string
          catalog_item_id: string | null
          close_outcome: string | null
          closed_at: string | null
          closes_at: string | null
          created_at: string
          deposit_amount: number | null
          description: string | null
          fulfillment_type: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          image: string | null
          moq: number
          owner_user_id: string
          pledged_quantity: number
          regular_price: number
          status: Database["public"]["Enums"]["entity_status"]
          tiers: NonNullable<Json>
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_pledge_reject_deposit: {
        Args: { p_deal_id: string; p_pledger_user_id: string }
        Returns: {
          created_at: string
          deal_id: string
          delivery_address: string | null
          deposit_amount: number | null
          deposit_method: string | null
          deposit_reference: string | null
          deposit_status: string
          id: string
          notes: string | null
          quantity: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deal_pledges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_redemption_stats: {
        Args: { p_deal_id: string }
        Returns: {
          pending: number
          redeemed: number
          total: number
        }[]
      }
      bulk_deal_token_redeem: {
        Args: { p_business_id?: string; p_token_code: string }
        Returns: {
          balance_due: number | null
          business_id: string | null
          created_at: string
          deal_id: string
          deposit_paid: number | null
          holder_user_id: string
          id: string
          issuer_user_id: string
          item_label: string | null
          pickup_pin: string | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          status: string
          token_code: string
          unit_price: number | null
          valid_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "bulk_deal_tokens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bulk_deal_tokens_for_deal: {
        Args: { p_deal_id: string }
        Returns: {
          balance_due: number | null
          business_id: string | null
          created_at: string
          deal_id: string
          deposit_paid: number | null
          holder_user_id: string
          id: string
          issuer_user_id: string
          item_label: string | null
          pickup_pin: string | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          status: string
          token_code: string
          unit_price: number | null
          valid_until: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "bulk_deal_tokens"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      bump_business_metric: {
        Args: { p_business_id: string; p_metric: string }
        Returns: undefined
      }
      bump_provider_views: {
        Args: { p_provider_id: string }
        Returns: undefined
      }
      business_active_deliveries: {
        Args: { p_business_id: string }
        Returns: {
          agent_avatar: string
          agent_heading: number
          agent_lat: number
          agent_lng: number
          agent_name: string
          agent_phone: string
          agent_user_id: string
          appointment_id: string
          arrived_at: string
          batch_id: string
          batch_status: string
          cancel_note: string
          cancel_reason: string
          cancelled_by: string
          created_at: string
          customer_name: string
          date_label: string
          delivered_at: string
          delivery_address_line: string
          delivery_eta_text: string
          delivery_lat: number
          delivery_lng: number
          handoff_verified: boolean
          id: string
          live_status: string
          picked_up_at: string
          position_at: string
          scheduled_for: string
          started_at: string
          status: string
          stop_order: number
          time_label: string
        }[]
      }
      business_cash_outstanding: {
        Args: { p_business_id: string }
        Returns: {
          agent_name: string
          amount: number
          appointment_id: string
          customer_name: string
          delivered_at: string
        }[]
      }
      business_cash_to_settle: {
        Args: { p_business_id: string }
        Returns: {
          agent_name: string
          agent_user_id: string
          amount: number
          oldest: string
          orders: number
        }[]
      }
      business_delivery_queue: {
        Args: { p_business_id: string }
        Returns: {
          appointment_id: string
          created_at: string
          customer_name: string
          delivery_address_line: string
          delivery_fee: number
          is_asap: boolean
          is_out_of_range: boolean
          package_name: string
          package_price: number
          payment_method: string
          payment_status: string
          ready_at: string
          scheduled_for: string
          time_label: string
        }[]
      }
      business_delivery_stats: {
        Args: { p_business_id: string; p_days?: number }
        Returns: Json
      }
      business_delivery_team: {
        Args: { p_business_id: string }
        Returns: {
          user_id: string
          name: string
          avatar: string | null
          is_self: boolean
          on_duty: boolean
        }[]
      }
      business_login_attempt: {
        Args: { p_login_id: string; p_password: string }
        Returns: {
          business_id: string
          business_name: string
          session_id: string
          status: string
        }[]
      }
      business_manager_ids: {
        Args: { p_business_id: string }
        Returns: string[]
      }
      business_slot_capacities: {
        Args: { p_business_id: string }
        Returns: {
          max_party_size: number
          package_id: string
          slot_capacity: number
        }[]
      }
      business_switch_package: {
        Args: {
          p_business_id: string
          p_package_key: string
          p_reason?: string
        }
        Returns: Json
      }
      businesses_nearby: {
        Args: {
          in_category?: string
          in_category_ids?: string[]
          in_lat: number
          in_limit?: number
          in_lng: number
          in_offset?: number
          in_radius_km?: number
          in_sort?: string
        }
        Returns: {
          aadhaar_doc_url: string | null
          address_line1: string | null
          available_until: string | null
          bookings_enabled: boolean | null
          boost_reminder_sent: boolean
          boosted_until: string | null
          broadcast_radius: number
          broadcast_radius_km: number | null
          call_count: number | null
          category_id: string | null
          category_name: string | null
          city: string | null
          cover_image: string | null
          created_at: string | null
          default_slot_capacity: number
          deleted_at: string | null
          delivery_enabled: boolean
          delivery_fee: number
          delivery_prep_min: number
          delivery_proof_allowed: boolean
          delivery_radius_km: number | null
          delivery_time: string | null
          deposit_percent: number
          description: string | null
          directions_count: number | null
          disabled_at: string | null
          email: string | null
          free_delivery_above: number | null
          fulfillment_capabilities: Json | null
          gallery: string[] | null
          geom: unknown
          has_upi: boolean
          hours: string | null
          id: string
          is_available_now: boolean | null
          is_boosted: boolean | null
          is_featured: boolean | null
          is_new: boolean | null
          is_open_now: boolean | null
          is_verified: boolean | null
          lat: number | null
          lead_credits: number
          lng: number | null
          location_public: boolean | null
          location_review_status: string
          max_concurrent_bookings: number | null
          min_order_amount: number
          name: string
          offer_text: string | null
          opening_date: string | null
          operating_model:
            | Database["public"]["Enums"]["business_operating_model"]
            | null
          owner_enabled: boolean
          owner_user_id: string | null
          package_key: string | null
          package_mismatch_dismissed_category: string | null
          pan_doc_url: string | null
          payment_timing: string
          pending_lat: number | null
          pending_lng: number | null
          pending_location_requested_at: string | null
          phone: string | null
          pincode: string | null
          price_for_two: number | null
          pro_until: string | null
          rating_avg: number | null
          rating_count: number | null
          rejection_reason: string | null
          show_email_publicly: boolean | null
          show_phone_publicly: boolean | null
          slug: string | null
          special_hours: Json | null
          status: Database["public"]["Enums"]["entity_status"] | null
          stay_profile: Json | null
          sub_category: string | null
          tags: string[] | null
          upi_id: string | null
          upi_qr_path: string | null
          verification_document_url: string | null
          verification_documents: string[]
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          view_count: number | null
          whatsapp: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "businesses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      can_comment_on_post: { Args: { p_post_id: string }; Returns: boolean }
      can_manage_business: { Args: { p_business_id: string }; Returns: boolean }
      can_react_to_comment: { Args: { p_comment_id: string }; Returns: boolean }
      cancel_customer_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cancel_delivery: {
        Args: { p_delivery_id: string; p_note?: string; p_reason: string }
        Returns: undefined
      }
      cancel_expired_agreements: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      catalog_item_adjust_quantity: {
        Args: { p_delta: number; p_id: string }
        Returns: {
          best_seller: boolean | null
          business_id: string | null
          description: string | null
          id: string
          image: string | null
          inventory_type: string
          is_food: boolean
          is_veg: boolean | null
          max_party_size: number
          name: string
          price: number
          provider_id: string | null
          quantity: number | null
          sale_price: number | null
          slot_capacity: number | null
          sort_order: number | null
          stock_status: Database["public"]["Enums"]["stock_status"] | null
        }
        SetofOptions: {
          from: "*"
          to: "catalog_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      category_counts_nearby: {
        Args: { in_lat?: number; in_lng?: number; in_radius_km?: number }
        Returns: {
          category_id: string
          kind: string
          listings: number
        }[]
      }
      check_bulk_deal_target_and_close: {
        Args: { p_deal_id: string }
        Returns: undefined
      }
      claim_customer_purge: { Args: { p_request_id: string }; Returns: boolean }
      claim_first_admin: { Args: { p_login_id: string }; Returns: undefined }
      clear_entity_password: {
        Args: { p_current_password: string; p_kind: string }
        Returns: undefined
      }
      clear_switch_pin: { Args: { p_current_pin: string }; Returns: undefined }
      close_expired_bulk_deals: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      close_expired_business_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      close_expired_requests: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      close_stale_queue_tokens: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      comment_gate_reason: { Args: { p_post_id: string }; Returns: string }
      community_comment_delete: { Args: { p_id: string }; Returns: undefined }
      community_comment_set_pinned: {
        Args: { p_id: string; p_pinned: boolean }
        Returns: {
          author_avatar: string | null
          author_name: string
          author_user_id: string | null
          body: string
          created_at: string | null
          edited_at: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          listing_id: string | null
          listing_type: string | null
          mentions: NonNullable<Json>
          parent_id: string | null
          phone_visibility: string | null
          pinned_at: string | null
          post_id: string
          shared_phone: string | null
        }
        SetofOptions: {
          from: "*"
          to: "post_comments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_comment_update: {
        Args: { p_body: string; p_id: string }
        Returns: {
          author_avatar: string | null
          author_name: string
          author_user_id: string | null
          body: string
          created_at: string | null
          edited_at: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          listing_id: string | null
          listing_type: string | null
          mentions: NonNullable<Json>
          parent_id: string | null
          phone_visibility: string | null
          pinned_at: string | null
          post_id: string
          shared_phone: string | null
        }
        SetofOptions: {
          from: "*"
          to: "post_comments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_poll_close: {
        Args: { p_id: string }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_post_add_recommendation: {
        Args: {
          p_by_name: string
          p_listing_id: string
          p_listing_type: string
          p_post_id: string
        }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_post_delete: { Args: { p_id: string }; Returns: undefined }
      community_post_hot_score: {
        Args: { in_comments: number; in_created_at: string; in_likes: number }
        Returns: number
      }
      community_post_set_profile_visibility: {
        Args: { p_id: string; p_show: boolean }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_post_set_resolved: {
        Args: { p_id: string; p_resolved: boolean }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_post_update: {
        Args: {
          p_body?: string
          p_clear_tagged_listing?: boolean
          p_comment_policy?: string
          p_hide_like_count?: boolean
          p_id: string
          p_image?: string
          p_image_alt?: string
          p_last_seen?: string
          p_media?: string[]
          p_pickup_note?: string
          p_reward?: string
          p_tagged_listing?: Json
          p_title: string
        }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_posts_feed: {
        Args: {
          in_lat?: number
          in_limit?: number
          in_lng?: number
          in_offset?: number
          in_query?: string
          in_radius_km?: number
          in_sort?: string
          in_type?: string
        }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }[]
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      community_posts_nearby: {
        Args: {
          in_lat: number
          in_limit?: number
          in_lng: number
          in_offset?: number
          in_radius_km?: number
        }
        Returns: {
          allow_comments: boolean
          area: string | null
          author_avatar: string | null
          author_name: string
          author_ref_id: string | null
          author_type: string
          author_user_id: string | null
          body: string | null
          comment_policy: string
          comments_count: number | null
          created_at: string | null
          expires_at: string | null
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hide_like_count: boolean
          id: string
          image: string | null
          image_alt: string | null
          last_seen: string | null
          lat: number | null
          likes_count: number | null
          lng: number | null
          media: string[]
          pickup_note: string | null
          poll_ended_notified_at: string | null
          poll_ends_at: string | null
          poll_options: Json | null
          recommendations: Json | null
          resolved: boolean | null
          reward: string | null
          severity: string | null
          show_on_profile: boolean
          tagged_listing: Json | null
          title: string
          type: string
        }[]
        SetofOptions: {
          from: "*"
          to: "community_posts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      community_search_tsquery: { Args: { p_q: string }; Returns: unknown }
      complete_merchant_order_action: {
        Args: { p_action: string; p_eta_text: string; p_id: string }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_handoff: {
        Args: { p_code: string; p_delivery_id: string }
        Returns: boolean
      }
      count_my_active_deliveries: {
        Args: { p_business_id?: string }
        Returns: number
      }
      custom_payment_confirm: {
        Args: { p_id: string }
        Returns: {
          amount: number
          confirmed_at: string | null
          created_at: string
          id: string
          method: string
          note: string | null
          payer_avatar: string | null
          payer_name: string | null
          payer_user_id: string
          reference: string | null
          status: string
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_type: string
        }
        SetofOptions: {
          from: "*"
          to: "custom_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      custom_payment_create: {
        Args: {
          p_amount: number
          p_method: string
          p_note?: string
          p_reference?: string
          p_target_id: string
          p_target_type: string
        }
        Returns: {
          amount: number
          confirmed_at: string | null
          created_at: string
          id: string
          method: string
          note: string | null
          payer_avatar: string | null
          payer_name: string | null
          payer_user_id: string
          reference: string | null
          status: string
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_type: string
        }
        SetofOptions: {
          from: "*"
          to: "custom_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      custom_payment_reject: {
        Args: { p_id: string }
        Returns: {
          amount: number
          confirmed_at: string | null
          created_at: string
          id: string
          method: string
          note: string | null
          payer_avatar: string | null
          payer_name: string | null
          payer_user_id: string
          reference: string | null
          status: string
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_type: string
        }
        SetofOptions: {
          from: "*"
          to: "custom_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      customer_onboarding: {
        Args: { p_action?: string; p_payload?: Json }
        Returns: Json
      }
      customer_ready_for_redelivery: {
        Args: { p_appointment_id: string }
        Returns: boolean
      }
      decide_business_session: {
        Args: { p_approve: boolean; p_session_id: string }
        Returns: undefined
      }
      decline_delivery_batch: {
        Args: { p_batch_id: string }
        Returns: {
          accepted_at: string | null
          accuracy: number | null
          agent_user_id: string
          business_id: string
          completed_at: string | null
          created_at: string
          heading: number | null
          id: string
          lat: number | null
          lng: number | null
          position_at: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "delivery_batches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decline_solo_delivery: {
        Args: { p_delivery_id: string }
        Returns: boolean
      }
      delete_business: { Args: { p_business_id: string }; Returns: undefined }
      delivery_collect_cash: {
        Args: { p_delivery_id: string }
        Returns: number
      }
      delivery_mark_picked_up: {
        Args: { p_delivery_id: string }
        Returns: boolean
      }
      delivery_proof: {
        Args: { p_delivery_id: string }
        Returns: {
          can_record: boolean
          proof_allowed: boolean
          proof_at: string
          proof_note: string
          proof_photo_url: string
          waited_min: number
        }[]
      }
      delivery_record_proof: {
        Args: { p_delivery_id: string; p_note?: string; p_photo_url: string }
        Returns: boolean
      }
      disablelongtransactions: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dismiss_business_package_mismatch: {
        Args: { p_business_id: string; p_category_signature: string }
        Returns: undefined
      }
      distance_km: {
        Args: {
          in_lat: number
          in_lng: number
          row_lat: number
          row_lng: number
        }
        Returns: number
      }
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { column_name: string; table_name: string }; Returns: string }
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string }
      emergency_contact_add_by_identifier: {
        Args: { p_identifier: string }
        Returns: {
          contact_avatar: string
          contact_name: string
          contact_user_id: string
        }[]
      }
      emit_event: {
        Args: {
          p_actor_role?: string
          p_name: string
          p_props?: Json
          p_seller_id?: string
          p_seller_type?: string
        }
        Returns: undefined
      }
      enablelongtransactions: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      escalate_overdue_delivery_orders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      expire_stale_asap_orders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      expire_stale_rows: { Args: Record<PropertyKey, never>; Returns: Json }
      geometry: { Args: { "": string }; Returns: unknown }
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geomfromewkt: { Args: { "": string }; Returns: unknown }
      get_delivery_duty: { Args: Record<PropertyKey, never>; Returns: boolean }
      get_entity_recovery_question: {
        Args: { p_kind: string }
        Returns: {
          question_id: string
          question_text: string
        }[]
      }
      get_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar: string
          is_provider: boolean
          metric: string
          name: string
          rank: number
          target_id: string
          value: string
        }[]
      }
      get_live_share: {
        Args: { p_share_id: string }
        Returns: {
          accuracy: number
          ended_at: string
          heading: number
          id: string
          lat: number
          lng: number
          sharer_avatar: string
          sharer_name: string
          sharer_user_id: string
          started_at: string
          status: string
          updated_at: string
        }[]
      }
      get_nearby_user_ids: {
        Args: { p_lat: number; p_lng: number; p_radius_km: number }
        Returns: string[]
      }
      get_own_coords: {
        Args: Record<PropertyKey, never>
        Returns: {
          lat: number
          lng: number
        }[]
      }
      get_public_whatsapp: { Args: { p_user_id: string }; Returns: string }
      get_own_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_login_id: string | null
          alias: string | null
          area: string | null
          avatar: string | null
          business_password_hash: string | null
          business_recovery_answer_hash: string | null
          business_recovery_question_id: string | null
          business_recovery_question_text: string | null
          city: string | null
          created_at: string | null
          customer_deleted_at: string | null
          customer_enabled: boolean
          email: string | null
          id: string
          interest_category_ids: string[] | null
          language: string | null
          lat: number | null
          lng: number | null
          location_public: boolean | null
          name: string
          notif_nearby_alerts: boolean
          notif_nearby_requests: boolean
          notif_new_business: boolean
          notif_offers: boolean
          notif_quiet_hours: boolean
          notif_silent: boolean
          notification_radius_km: number | null
          onboarding_completed_at: string | null
          phone: string | null
          provider_password_hash: string | null
          provider_recovery_answer_hash: string | null
          provider_recovery_question_id: string | null
          provider_recovery_question_text: string | null
          rating_avg: number | null
          rating_count: number | null
          roles: string[]
          show_asks_publicly: boolean | null
          show_badges_publicly: boolean | null
          show_city_publicly: boolean | null
          show_email_publicly: boolean | null
          show_name_publicly: boolean | null
          show_phone_publicly: boolean | null
          show_posts_publicly: boolean | null
          show_rating_publicly: boolean | null
          society_id: string | null
          switch_pin_hash: string | null
          terms_accepted_at: string | null
          terms_accepted_version: string | null
          timezone: string | null
          unit_number: string | null
          whatsapp: string | null
          show_whatsapp_publicly: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "users"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_payment_upi_destination: {
        Args: {
          p_context_id?: string
          p_context_type?: string
          p_target_id: string
          p_target_type: string
        }
        Returns: string | null
      }
      get_public_profile: {
        Args: { target_id: string }
        Returns: {
          alias: string
          area: string
          avatar: string
          created_at: string
          distance_band: string | null
          distance_km: number | null
          email: string
          id: string
          name: string
          phone: string
          rating_avg: number
          rating_count: number
          show_asks_publicly: boolean
          show_badges_publicly: boolean
          show_city_publicly: boolean
          show_email_publicly: boolean
          show_name_publicly: boolean
          show_phone_publicly: boolean
          show_posts_publicly: boolean
          show_rating_publicly: boolean
        }[]
      }
      get_shared_location: {
        Args: { p_target: string }
        Returns: {
          lat: number
          lng: number
        }[]
      }
      get_tracking: {
        Args: { p_token: string }
        Returns: {
          agent_heading: number
          agreement_id: string
          dest_lat: number
          dest_lng: number
          eta_minutes: number
          is_delivery: boolean
          live_status: string
          provider_avatar: string
          provider_lat: number
          provider_lng: number
          provider_name: string
          stops_before: number
          store_lat: number
          store_lng: number
          store_name: string
        }[]
      }
      gettransactionid: { Args: Record<PropertyKey, never>; Returns: unknown }
      grant_business_access: {
        Args: { p_business_id: string; p_identifier: string }
        Returns: {
          grantee_name: string
          session_id: string
        }[]
      }
      grant_team_access: {
        Args: {
          p_business_id: string
          p_identifier: string
          p_scopes: string[]
        }
        Returns: {
          grantee_name: string
          session_id: string
        }[]
      }
      grant_team_member_access: {
        Args: {
          p_business_id: string
          p_identifier: string
          p_scopes: string[]
        }
        Returns: {
          grantee_name: string
          session_id: string
        }[]
      }
      group_buy_issue_tokens: {
        Args: {
          p_agreement_id: string
          p_business_id?: string
          p_request_id: string
          p_unit_price?: number
          p_valid_until?: string
        }
        Returns: number
      }
      group_buy_join: {
        Args: {
          p_delivery_address?: string
          p_notes?: string
          p_quantity?: number
          p_request_id: string
        }
        Returns: {
          area: string | null
          budget_max: number | null
          budget_min: number | null
          bulk_price_per_unit: number | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          deadline: string | null
          description: string | null
          expires_at: string | null
          expires_in_hrs: number | null
          fulfillment_type: string | null
          geom: unknown
          group_agreement_id: string | null
          group_buy_target: number | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          is_anonymous: boolean | null
          is_boosted: boolean | null
          is_group_buy: boolean | null
          is_recurring: boolean | null
          is_urgent: boolean | null
          lat: number | null
          lng: number | null
          me_too_count: number | null
          photos: string[] | null
          proposal_count: number
          radius_km: number | null
          requester_user_id: string | null
          status: Database["public"]["Enums"]["request_status"] | null
          sub_category: string | null
          title: string
          view_count: number | null
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      group_buy_leave: {
        Args: { p_request_id: string }
        Returns: {
          area: string | null
          budget_max: number | null
          budget_min: number | null
          bulk_price_per_unit: number | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          deadline: string | null
          description: string | null
          expires_at: string | null
          expires_in_hrs: number | null
          fulfillment_type: string | null
          geom: unknown
          group_agreement_id: string | null
          group_buy_target: number | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          is_anonymous: boolean | null
          is_boosted: boolean | null
          is_group_buy: boolean | null
          is_recurring: boolean | null
          is_urgent: boolean | null
          lat: number | null
          lng: number | null
          me_too_count: number | null
          photos: string[] | null
          proposal_count: number
          radius_km: number | null
          requester_user_id: string | null
          status: Database["public"]["Enums"]["request_status"] | null
          sub_category: string | null
          title: string
          view_count: number | null
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      group_buy_redemption_stats: {
        Args: { p_agreement_id: string }
        Returns: {
          pending: number
          redeemed: number
          total: number
        }[]
      }
      group_buy_token_redeem: {
        Args: { p_token_code: string }
        Returns: {
          agreement_id: string
          business_id: string | null
          created_at: string
          holder_user_id: string
          id: string
          issuer_user_id: string
          item_label: string | null
          pickup_pin: string | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          request_id: string
          status: string
          token_code: string
          unit_price: number | null
          valid_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "group_buy_tokens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      group_buy_tokens_for_agreement: {
        Args: { p_agreement_id: string }
        Returns: {
          agreement_id: string
          business_id: string | null
          created_at: string
          holder_user_id: string
          id: string
          issuer_user_id: string
          item_label: string | null
          pickup_pin: string | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          request_id: string
          status: string
          token_code: string
          unit_price: number | null
          valid_until: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "group_buy_tokens"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_business_access: {
        Args: { p_business_id: string; p_uid: string }
        Returns: boolean
      }
      has_business_full_access: {
        Args: { p_business_id: string; p_uid: string }
        Returns: boolean
      }
      has_business_scope: {
        Args: { p_business_id: string; p_scope: string; p_uid: string }
        Returns: boolean
      }
      haversine_km: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      hook_before_user_created: { Args: { event: Json }; Returns: Json }
      hook_send_sms_blocked: { Args: { event: Json }; Returns: Json }
      hours_minutes: { Args: { p_time: string }; Returns: number }
      hours_open_at: {
        Args: { p_at: string; p_hours: string }
        Returns: boolean
      }
      hours_range_hit: {
        Args: { p_from: number; p_now: number; p_spill: boolean; p_to: number }
        Returns: boolean
      }
      increment_stamp: {
        Args: { p_card_id: string; p_code?: string; p_user_id: string }
        Returns: Json
      }
      is_request_owner: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      issue_loyalty_stamp_code: {
        Args: { p_card_id: string }
        Returns: string
      }
      is_admin:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { p_user_id: string }; Returns: boolean }
      is_blocked_between: {
        Args: { p_other_user_id: string }
        Returns: boolean
      }
      is_entity_password_set: { Args: { p_kind: string }; Returns: boolean }
      is_entity_recovery_set: { Args: { p_kind: string }; Returns: boolean }
      is_society_admin: {
        Args: { p_society_id: string; p_user_id: string }
        Returns: boolean
      }
      is_society_member: {
        Args: { p_society_id: string; p_user_id: string }
        Returns: boolean
      }
      is_switch_pin_set: { Args: Record<PropertyKey, never>; Returns: boolean }
      longtransactionsenabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mark_order_ready: { Args: { p_appointment_id: string }; Returns: boolean }
      mark_outstanding_paid: {
        Args: { p_appointment_id: string }
        Returns: boolean
      }
      marketplace_health: { Args: { p_days?: number }; Returns: Json }
      me_too_toggle: { Args: { p_request_id: string }; Returns: Json }
      my_business_access_scope: {
        Args: { p_business_id: string }
        Returns: {
          access_level: string
          scopes: string[]
        }[]
      }
      my_business_access_status: {
        Args: { p_business_id: string }
        Returns: boolean
      }
      my_day_no_at: { Args: { p_target_id: string }; Returns: number }
      my_delegated_business_password_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_id: string
          required: boolean
        }[]
      }
      my_delegated_businesses: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_request_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_deliveries: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_due: number
          appointment_id: string
          batch_id: string
          batch_lat: number
          batch_lng: number
          batch_status: string
          business_address: string
          business_id: string
          business_lat: number
          business_lng: number
          business_name: string
          business_phone: string
          cash_collected_at: string
          created_at: string
          customer_area: string
          customer_name: string
          customer_phone: string
          date_label: string
          delivered_at: string
          delivery_address_line: string
          delivery_fee: number
          delivery_lat: number
          delivery_lng: number
          handoff_code: string
          handoff_verified: boolean
          id: string
          is_owner_delivery: boolean
          items: Json
          lat: number
          live_status: string
          lng: number
          order_notes: string
          order_ready_at: string
          package_name: string
          payment_method: string
          payment_status: string
          picked_up_at: string
          requested_window: string
          scheduled_for: string
          status: string
          stop_order: number
          time_label: string
        }[]
      }
      my_delivery_progress: {
        Args: { p_appointment_id: string }
        Returns: {
          agent_avatar: string
          agent_heading: number
          agent_lat: number
          agent_lng: number
          agent_name: string
          agent_phone: string
          agent_position_at: string
          agent_revealed: boolean
          business_phone: string
          cancel_note: string
          cancel_reason: string
          dest_address: string
          dest_lat: number
          dest_lng: number
          eta_minutes: number
          eta_text: string
          handoff_code: string
          handoff_verified: boolean
          id: string
          live_status: string
          picked_up: boolean
          status: string
          stops_before: number
          store_address: string
          store_lat: number
          store_lng: number
          store_name: string
        }[]
      }
      my_duty_blockers: {
        Args: Record<PropertyKey, never>
        Returns: {
          blocking_batch_id: string
          blocking_count: number
          blocking_delivery_id: string
        }[]
      }
      my_engagement_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_agreements: boolean
          has_queues: boolean
          has_stay: boolean
          has_stay_invite: boolean
        }[]
      }
      my_live_share_recipients: {
        Args: Record<PropertyKey, never>
        Returns: {
          recipient_avatar: string
          recipient_name: string
          recipient_user_id: string
        }[]
      }
      neighborhood_today: {
        Args: { in_lat: number; in_lng: number; in_radius_m?: number }
        Returns: Json
      }
      new_handoff_code: { Args: Record<PropertyKey, never>; Returns: string }
      new_order_code: { Args: Record<PropertyKey, never>; Returns: string }
      notification_push_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          functions_url_configured: boolean
          pg_net_installed: boolean
          service_role_key_configured: boolean
          trigger_installed: boolean
        }[]
      }
      notify_agreement_confirm: {
        Args: { p_agreement_id: string; p_recipient_user_id: string }
        Returns: undefined
      }
      notify_ended_polls: { Args: Record<PropertyKey, never>; Returns: number }
      nudge_pending_asap_orders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      orphan_story_files: {
        Args: { p_limit?: number }
        Returns: {
          name: string
        }[]
      }
      orphan_verification_files: {
        Args: { p_limit?: number }
        Returns: {
          name: string
        }[]
      }
      person_first_name: { Args: { p_uid: string }; Returns: string }
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string }
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: string
      }
      postgis_extensions_upgrade: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_full_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_geos_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_build_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_revision: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_libjson_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_liblwgeom_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_libprotobuf_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_libxml_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_proj_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_build_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_installed: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_released: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_svn_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_type_name: {
        Args: {
          coord_dimension: number
          geomname: string
          use_new_name?: boolean
        }
        Returns: string
      }
      postgis_version: { Args: Record<PropertyKey, never>; Returns: string }
      pg_accept_stay_invite: {
        Args: { p_invite_code?: string; p_resident_id?: string }
        Returns: Database["public"]["Tables"]["pg_residents"]["Row"]
      }
      pg_claim_rent_payment: {
        Args: { p_due_id: string; p_method: string; p_reference?: string }
        Returns: Database["public"]["Tables"]["pg_rent_dues"]["Row"]
      }
      pg_create_rent_due: {
        Args: {
          p_amount: number
          p_billing_month: string
          p_due_date?: string
          p_resident_id: string
          p_title: string
        }
        Returns: Database["public"]["Tables"]["pg_rent_dues"]["Row"]
      }
      pg_create_ticket: {
        Args: {
          p_category: string
          p_description?: string
          p_resident_id: string
          p_title: string
        }
        Returns: Database["public"]["Tables"]["pg_tickets"]["Row"]
      }
      pg_decide_rent_payment: {
        Args: { p_action: string; p_due_id: string; p_reason?: string }
        Returns: Database["public"]["Tables"]["pg_rent_dues"]["Row"]
      }
      pg_decline_stay_invite: {
        Args: { p_resident_id: string }
        Returns: undefined
      }
      pg_generate_monthly_rent: {
        Args: { p_billing_month: string; p_business_id: string; p_title?: string }
        Returns: Json
      }
      pg_my_pending_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          bed_label: string | null
          business_area: string | null
          business_avatar: string | null
          business_id: string
          business_name: string
          deposit_amount: number
          due_day: number
          link_status: string
          monthly_rent: number
          resident_id: string
          room_label: string
        }[]
      }
      pg_my_stays: {
        Args: Record<PropertyKey, never>
        Returns: {
          bed_label: string | null
          business_area: string | null
          business_avatar: string | null
          business_city: string | null
          business_id: string
          business_name: string
          business_phone: string | null
          business_upi_id: string | null
          business_upi_qr_path: string | null
          deposit_amount: number
          due_day: number
          link_status: string
          monthly_rent: number
          move_in_date: string
          move_out_date: string | null
          resident_id: string
          room_label: string
          status: string
        }[]
      }
      pg_update_resident_status: {
        Args: { p_move_out_date?: string; p_resident_id: string; p_status: string }
        Returns: Database["public"]["Tables"]["pg_residents"]["Row"]
      }
      pg_update_ticket_status: {
        Args: { p_resolution_note?: string; p_status: string; p_ticket_id: string }
        Returns: Database["public"]["Tables"]["pg_tickets"]["Row"]
      }
      pg_upsert_resident: {
        Args: {
          p_bed_label?: string
          p_business_id: string
          p_catalog_item_id?: string
          p_deposit_amount?: number
          p_due_day?: number
          p_invite_alias?: string
          p_monthly_rent: number
          p_move_in_date?: string
          p_notes?: string
          p_resident_id?: string
          p_resident_name: string
          p_resident_phone: string
          p_room_label: string
        }
        Returns: Database["public"]["Tables"]["pg_residents"]["Row"]
      }
      poll_vote_totals: {
        Args: { p_post_ids: string[] }
        Returns: {
          option_id: string
          post_id: string
          vote_count: number
        }[]
      }
      postgis_wagyu_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      proposal_submit_counter: {
        Args: { p_amount: number; p_message?: string; p_proposal_id: string }
        Returns: {
          amount: number
          by_role: string | null
          by_user_id: string | null
          created_at: string
          id: string
          message: string
          proposal_id: string
        }
        SetofOptions: {
          from: "*"
          to: "proposal_counters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      provider_content_context: {
        Args: { in_lat: number; in_lng: number; in_provider_ids: string[] }
        Returns: {
          at_base: boolean
          distance_km: number
          is_live: boolean
          last_active_at: string | null
          outside_service_area: boolean
          provider_id: string
        }[]
      }
      provider_live_spot_set_enabled: {
        Args: { in_enabled: boolean; in_provider_id: string }
        Returns: Json
      }
      provider_live_spot_status: { Args: { in_provider_id: string }; Returns: Json }
      provider_live_spot_update: {
        Args: {
          in_accuracy_m?: number
          in_is_mock?: boolean
          in_lat: number
          in_lng: number
          in_provider_id: string
        }
        Returns: Json
      }
      provider_update_service_location: {
        Args: {
          p_area?: string
          p_lat: number
          p_lng: number
          p_provider_id: string
        }
        Returns: Database["public"]["Tables"]["providers"]["Row"]
      }
      set_listing_upi: {
        Args: {
          p_target_id: string
          p_target_type: string
          p_upi_id?: string
        }
        Returns: undefined
      }
      provider_leads: {
        Args: { p_provider_id: string }
        Returns: {
          created_at: string
          from_alias: string
          from_avatar: string
          from_name: string
          from_phone: string
          from_user_id: string
          handled: boolean
          id: string
          kind: string
          note: string
          provider_id: string
        }[]
      }
      providers_nearby: {
        Args: {
          in_category?: string
          in_category_ids?: string[]
          in_lat: number
          in_limit?: number
          in_lng: number
          in_offset?: number
          in_radius_km?: number
          in_sort?: string
        }
        Returns: {
          availability_note: string | null
          available_until: string | null
          avatar: string | null
          bio: string | null
          bookings_enabled: boolean | null
          boost_reminder_sent: boolean
          category_id: string | null
          category_name: string | null
          created_at: string | null
          deleted_at: string | null
          deposit_percent: number
          disabled_at: string | null
          display_name: string
          email: string | null
          geom: unknown
          has_upi: boolean
          id: string
          is_available_now: boolean | null
          is_new: boolean | null
          is_open_now: boolean | null
          is_verified: boolean | null
          jobs_done: number | null
          lat: number | null
          lead_credits: number
          lng: number | null
          location_public: boolean | null
          owner_enabled: boolean
          package_key: string | null
          payment_timing: string
          phone: string | null
          rating_avg: number | null
          rating_count: number | null
          rejection_reason: string | null
          response_time: string | null
          service_radius_km: number | null
          show_email_publicly: boolean | null
          show_phone_publicly: boolean | null
          skills: string[] | null
          starting_price: number | null
          status: Database["public"]["Enums"]["entity_status"] | null
          sub_category: string | null
          upi_id: string | null
          upi_qr_url: string | null
          user_id: string | null
          verification_document_url: string | null
          verification_documents: string[]
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          view_count: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "providers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      purge_expired_stories: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purge_old_rows: { Args: Record<PropertyKey, never>; Returns: Json }
      queue_token_create_walk_in: {
        Args: {
          p_business_id: string
          p_customer_name: string
          p_party_size?: string
        }
        Returns: {
          arrived_at: string | null
          business_id: string
          closed_reason: string | null
          created_at: string
          customer_name: string
          customer_user_id: string | null
          id: string
          party_size: string
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "queue_tokens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      queue_waiting_line: {
        Args: { p_business_ids: string[] }
        Returns: {
          business_id: string
          line_position: number
          my_token_id: string
          party_size: string
        }[]
      }
      quote_appointment_payment: { Args: { p_id: string }; Returns: number }
      record_login_acceptance: {
        Args: { p_attempt_id: string; p_user_agent?: string; p_version: string }
        Returns: undefined
      }
      record_terms_acceptance: {
        Args: { p_user_agent?: string; p_version: string }
        Returns: undefined
      }
      release_phone_login: { Args: { p_user_id: string }; Returns: undefined }
      renew_location_share: {
        Args: { p_requester: string }
        Returns: undefined
      }
      reply_to_rating: {
        Args: { p_rating_id: string; p_reply: string }
        Returns: {
          agreement_id: string | null
          comment: string | null
          created_at: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          is_verified_booking: boolean
          owner_reply: string | null
          owner_reply_at: string | null
          ratee_id: string
          ratee_type: string
          rater_user_id: string | null
          rating: number
          tip: number | null
        }
        SetofOptions: {
          from: "*"
          to: "ratings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_location_share: { Args: { p_owner: string }; Returns: undefined }
      request_payment_nudge: {
        Args: { p_id: string; p_kind: string }
        Returns: Json
      }
      reschedule_appointment: {
        Args: {
          p_date_label: string
          p_notes?: string
          p_original_id: string
          p_package_id?: string
          p_package_name?: string
          p_package_price?: number
          p_photo_url?: string
          p_scheduled_for: string
          p_time_label: string
        }
        Returns: {
          cancelled_by: string | null
          cash_collected_amount: number | null
          cash_collected_at: string | null
          cash_outstanding_amount: number | null
          cash_settled_at: string | null
          client_claim_id: string | null
          created_at: string | null
          customer_avatar: string | null
          customer_name: string | null
          customer_user_id: string
          date_label: string | null
          delivery_address_line: string | null
          delivery_eta_text: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          fulfillment_type: string
          id: string
          is_asap: boolean
          is_out_of_range: boolean | null
          is_walk_in: boolean
          notes: string | null
          nudged_at: string | null
          overdue_nudged_at: string | null
          package_id: string | null
          package_name: string | null
          package_price: number | null
          party_size: number
          payment_amount: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          photo_url: string | null
          ready_at: string | null
          requested_delivery_window: string | null
          rescheduled_from: string | null
          response_note: string | null
          scheduled_for: string
          status: string
          target_avatar: string | null
          target_id: string
          target_name: string | null
          target_owner_user_id: string
          target_package_key: string | null
          target_type: string
          time_label: string | null
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reserve_catalog_item: { Args: { p_item_id: string }; Returns: undefined }
      reserve_catalog_items: { Args: { p_items: Json }; Returns: undefined }
      review_listing_category_change: {
        Args: { p_request_id: string; p_approve: boolean }
        Returns: undefined
      }
      reset_entity_password_via_recovery: {
        Args: { p_answer: string; p_kind: string; p_new_password: string }
        Returns: undefined
      }
      resolve_admin_email: { Args: { p_login_id: string }; Returns: string }
      resolve_slot_capacity: {
        Args: {
          p_package_id: string
          p_target_id: string
          p_target_type: string
        }
        Returns: number
      }
      respond_location_share: {
        Args: { p_approve: boolean; p_requester: string }
        Returns: undefined
      }
      revoke_business_session: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      revoke_live_share_recipient: {
        Args: { p_recipient_user_id: string }
        Returns: undefined
      }
      revoke_location_share: {
        Args: { p_requester: string }
        Returns: undefined
      }
      claim_recent_notification_digest: { Args: never; Returns: Json }
      revoke_my_shared_login_sessions: { Args: never; Returns: number }
      respond_to_follow_request: { Args: { p_accept: boolean; p_requester_user_id: string }; Returns: undefined }
      set_personal_follow: { Args: { p_follow: boolean; p_target_user_id: string }; Returns: string }
      search_businesses_nearby: {
        Args: {
          in_lat?: number
          in_limit?: number
          in_lng?: number
          in_offset?: number
          in_q: string
          in_radius_km?: number
        }
        Returns: {
          aadhaar_doc_url: string | null
          address_line1: string | null
          available_until: string | null
          bookings_enabled: boolean | null
          boost_reminder_sent: boolean
          boosted_until: string | null
          broadcast_radius: number
          broadcast_radius_km: number | null
          call_count: number | null
          category_id: string | null
          category_name: string | null
          city: string | null
          cover_image: string | null
          created_at: string | null
          default_slot_capacity: number
          deleted_at: string | null
          delivery_enabled: boolean
          delivery_fee: number
          delivery_prep_min: number
          delivery_proof_allowed: boolean
          delivery_radius_km: number | null
          delivery_time: string | null
          deposit_percent: number
          description: string | null
          directions_count: number | null
          disabled_at: string | null
          email: string | null
          free_delivery_above: number | null
          fulfillment_capabilities: Json | null
          gallery: string[] | null
          geom: unknown
          has_upi: boolean
          hours: string | null
          id: string
          is_available_now: boolean | null
          is_boosted: boolean | null
          is_featured: boolean | null
          is_new: boolean | null
          is_open_now: boolean | null
          is_verified: boolean | null
          lat: number | null
          lead_credits: number
          lng: number | null
          location_public: boolean | null
          location_review_status: string
          max_concurrent_bookings: number | null
          min_order_amount: number
          name: string
          offer_text: string | null
          opening_date: string | null
          operating_model:
            | Database["public"]["Enums"]["business_operating_model"]
            | null
          owner_enabled: boolean
          owner_user_id: string | null
          package_key: string | null
          package_mismatch_dismissed_category: string | null
          pan_doc_url: string | null
          payment_timing: string
          pending_lat: number | null
          pending_lng: number | null
          pending_location_requested_at: string | null
          phone: string | null
          pincode: string | null
          price_for_two: number | null
          pro_until: string | null
          rating_avg: number | null
          rating_count: number | null
          rejection_reason: string | null
          show_email_publicly: boolean | null
          show_phone_publicly: boolean | null
          slug: string | null
          special_hours: Json | null
          status: Database["public"]["Enums"]["entity_status"] | null
          stay_profile: Json | null
          sub_category: string | null
          tags: string[] | null
          upi_id: string | null
          upi_qr_path: string | null
          verification_document_url: string | null
          verification_documents: string[]
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          view_count: number | null
          whatsapp: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "businesses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_providers_nearby: {
        Args: {
          in_lat?: number
          in_limit?: number
          in_lng?: number
          in_offset?: number
          in_q: string
          in_radius_km?: number
        }
        Returns: {
          availability_note: string | null
          available_until: string | null
          avatar: string | null
          bio: string | null
          bookings_enabled: boolean | null
          boost_reminder_sent: boolean
          category_id: string | null
          category_name: string | null
          created_at: string | null
          deleted_at: string | null
          deposit_percent: number
          disabled_at: string | null
          display_name: string
          email: string | null
          geom: unknown
          has_upi: boolean
          id: string
          is_available_now: boolean | null
          is_new: boolean | null
          is_open_now: boolean | null
          is_verified: boolean | null
          jobs_done: number | null
          lat: number | null
          lead_credits: number
          lng: number | null
          location_public: boolean | null
          owner_enabled: boolean
          package_key: string | null
          payment_timing: string
          phone: string | null
          rating_avg: number | null
          rating_count: number | null
          rejection_reason: string | null
          response_time: string | null
          service_radius_km: number | null
          show_email_publicly: boolean | null
          show_phone_publicly: boolean | null
          skills: string[] | null
          starting_price: number | null
          status: Database["public"]["Enums"]["entity_status"] | null
          sub_category: string | null
          upi_id: string | null
          upi_qr_url: string | null
          user_id: string | null
          verification_document_url: string | null
          verification_documents: string[]
          verification_reason: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string | null
          view_count: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "providers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      set_admin_login_id: { Args: { p_new_id: string }; Returns: undefined }
      set_business_availability: {
        Args: {
          p_available_now: boolean
          p_available_until?: string
          p_business_id: string
        }
        Returns: undefined
      }
      set_business_login: {
        Args: {
          p_access_level?: string
          p_business_id: string
          p_enabled: boolean
          p_login_id: string
          p_password: string
          p_require_approval: boolean
          p_scopes?: string[]
          p_session_hours: number
        }
        Returns: undefined
      }
      set_delivery_duty: { Args: { p_on_duty: boolean }; Returns: boolean }
      set_entity_password: {
        Args: {
          p_current_password?: string
          p_kind: string
          p_new_password: string
        }
        Returns: undefined
      }
      set_entity_recovery: {
        Args: {
          p_answer?: string
          p_current_password?: string
          p_kind: string
          p_question_id: string
          p_question_text?: string
        }
        Returns: undefined
      }
      set_switch_pin: {
        Args: { p_current_pin?: string; p_new_pin: string }
        Returns: undefined
      }
      settle_agent_cash: {
        Args: { p_agent_user_id: string; p_business_id: string }
        Returns: number
      }
      setup_entity_password_with_recovery: {
        Args: {
          p_answer?: string
          p_kind: string
          p_new_password: string
          p_question_id: string
          p_question_text?: string
        }
        Returns: undefined
      }
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown }
            Returns: number
          }
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number }
        Returns: string
      }
      st_asewkt: { Args: { "": string }; Returns: string }
      st_asgeojson:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: {
              geom_column?: string
              maxdecimaldigits?: number
              pretty_bool?: boolean
              r: Record<string, unknown>
            }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_asgml:
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
            }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
      st_askml:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string }
        Returns: string
      }
      st_asmarc21: { Args: { format?: string; geom: unknown }; Returns: string }
      st_asmvtgeom: {
        Args: {
          bounds: unknown
          buffer?: number
          clip_geom?: boolean
          extent?: number
          geom: unknown
        }
        Returns: unknown
      }
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_astext: { Args: { "": string }; Returns: string }
      st_astwkb:
        | {
            Args: {
              geom: unknown
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown[]
              ids: number[]
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
        Returns: string
      }
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown }
        Returns: unknown
      }
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number }
            Returns: unknown
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number }
            Returns: unknown
          }
      st_centroid: { Args: { "": string }; Returns: unknown }
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown }
        Returns: unknown
      }
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_collect: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean
          param_geom: unknown
          param_pctconvex: number
        }
        Returns: unknown
      }
      st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_coorddim: { Args: { geometry: unknown }; Returns: number }
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_crosses: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number }
        Returns: unknown
      }
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean }
            Returns: number
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number }
            Returns: number
          }
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number }
            Returns: unknown
          }
        | {
            Args: {
              dm?: number
              dx: number
              dy: number
              dz?: number
              geom: unknown
            }
            Returns: unknown
          }
      st_force3d: { Args: { geom: unknown; zvalue?: number }; Returns: unknown }
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number }
        Returns: unknown
      }
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number }
        Returns: unknown
      }
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number }
        Returns: unknown
      }
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number }
            Returns: unknown
          }
      st_geogfromtext: { Args: { "": string }; Returns: unknown }
      st_geographyfromtext: { Args: { "": string }; Returns: unknown }
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string }
      st_geomcollfromtext: { Args: { "": string }; Returns: unknown }
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean
          g: unknown
          max_iter?: number
          tolerance?: number
        }
        Returns: unknown
      }
      st_geometryfromtext: { Args: { "": string }; Returns: unknown }
      st_geomfromewkt: { Args: { "": string }; Returns: unknown }
      st_geomfromgeojson:
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": string }; Returns: unknown }
      st_geomfromgml: { Args: { "": string }; Returns: unknown }
      st_geomfromkml: { Args: { "": string }; Returns: unknown }
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown }
      st_geomfromtext: { Args: { "": string }; Returns: unknown }
      st_gmltosql: { Args: { "": string }; Returns: unknown }
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean }
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_hexagon: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_hexagongrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown }
        Returns: number
      }
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown }
        Returns: Database["public"]["CompositeTypes"]["valid_detail"]
        SetofOptions: {
          from: "*"
          to: "valid_detail"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown }
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string }
        Returns: unknown
      }
      st_linefromtext: { Args: { "": string }; Returns: unknown }
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown }
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number }
        Returns: unknown
      }
      st_locatebetween: {
        Args: {
          frommeasure: number
          geometry: unknown
          leftrightoffset?: number
          tomeasure: number
        }
        Returns: unknown
      }
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number }
        Returns: unknown
      }
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makevalid: {
        Args: { geom: unknown; params: string }
        Returns: unknown
      }
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number }
        Returns: unknown
      }
      st_mlinefromtext: { Args: { "": string }; Returns: unknown }
      st_mpointfromtext: { Args: { "": string }; Returns: unknown }
      st_mpolyfromtext: { Args: { "": string }; Returns: unknown }
      st_multilinestringfromtext: { Args: { "": string }; Returns: unknown }
      st_multipointfromtext: { Args: { "": string }; Returns: unknown }
      st_multipolygonfromtext: { Args: { "": string }; Returns: unknown }
      st_node: { Args: { g: unknown }; Returns: unknown }
      st_normalize: { Args: { geom: unknown }; Returns: unknown }
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string }
        Returns: unknown
      }
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean }
        Returns: number
      }
      st_pointfromtext: { Args: { "": string }; Returns: unknown }
      st_pointm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
        }
        Returns: unknown
      }
      st_pointz: {
        Args: {
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_pointzm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_polyfromtext: { Args: { "": string }; Returns: unknown }
      st_polygonfromtext: { Args: { "": string }; Returns: unknown }
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown }
        Returns: unknown
      }
      st_quantizecoordinates: {
        Args: {
          g: unknown
          prec_m?: number
          prec_x: number
          prec_y?: number
          prec_z?: number
        }
        Returns: unknown
      }
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number }
        Returns: unknown
      }
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string }
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number }
        Returns: unknown
      }
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number }
        Returns: unknown
      }
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown }
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number }
        Returns: unknown
      }
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_square: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_squaregrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number }
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number }
        Returns: unknown[]
      }
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown }
        Returns: unknown
      }
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_tileenvelope: {
        Args: {
          bounds?: unknown
          margin?: number
          x: number
          y: number
          zoom: number
        }
        Returns: unknown
      }
      st_touches: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string }
            Returns: unknown
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number }
            Returns: unknown
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown }
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown }
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number }
            Returns: unknown
          }
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown }
      st_wkttosql: { Args: { "": string }; Returns: unknown }
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number }
        Returns: unknown
      }
      start_live_share: {
        Args: { p_lat: number; p_lng: number }
        Returns: string
      }
      stop_live_share:
        | { Args: Record<PropertyKey, never>; Returns: undefined }
        | { Args: { p_share_id: string }; Returns: undefined }
      stories_nearby: {
        Args: {
          in_lat: number
          in_limit?: number
          in_lng: number
          in_radius_km?: number
        }
        Returns: {
          allowed_user_ids: string[] | null
          author_avatar: string
          author_name: string
          caption: string
          created_at: string | null
          cta: string
          expires_at: string
          geom: unknown
          hidden_at: string | null
          hidden_reason: string | null
          hidden_user_ids: string[] | null
          id: string
          image_url: string
          is_highlighted: boolean
          lat: number | null
          lng: number | null
          owner_id: string
          owner_type: string
          user_id: string | null
          visibility: string
        }[]
        SetofOptions: {
          from: "*"
          to: "stories"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      stryt_business_date: { Args: { p_at: string }; Returns: string }
      suggest_business_login: {
        Args: { p_business_id: string }
        Returns: string
      }
      sweep_my_appointments: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sweep_stale_appointment_holds: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sweep_stale_appointments: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      try_lease_phone_login: {
        Args: { p_seconds?: number; p_user_id: string }
        Returns: boolean
      }
      unlockrows: { Args: { "": string }; Returns: number }
      update_delivery_batch_position:
        | {
            Args: {
              p_accuracy?: number
              p_batch_id: string
              p_heading?: number
              p_lat: number
              p_lng: number
            }
            Returns: undefined
          }
        | {
            Args: {
              p_accuracy?: number
              p_batch_id: string
              p_heading?: number
              p_lat: number
              p_lng: number
              p_recorded_at?: string
              p_simulated?: boolean
            }
            Returns: undefined
          }
      update_delivery_position:
        | {
            Args: {
              p_accuracy?: number
              p_delivery_id: string
              p_heading?: number
              p_lat: number
              p_lng: number
            }
            Returns: undefined
          }
        | {
            Args: {
              p_accuracy?: number
              p_delivery_id: string
              p_heading?: number
              p_lat: number
              p_lng: number
              p_recorded_at?: string
              p_simulated?: boolean
            }
            Returns: undefined
          }
      update_live_share: {
        Args: {
          p_accuracy?: number
          p_heading?: number
          p_lat: number
          p_lng: number
        }
        Returns: undefined
      }
      update_team_member_scopes: {
        Args: { p_scopes: string[]; p_session_id: string }
        Returns: undefined
      }
      updategeometrysrid: {
        Args: {
          catalogn_name: string
          column_name: string
          new_srid_in: number
          schema_name: string
          table_name: string
        }
        Returns: string
      }
      verify_business_password: {
        Args: { p_business_id: string; p_password: string }
        Returns: boolean
      }
      verify_provider_password: {
        Args: { p_password: string; p_provider_id: string }
        Returns: boolean
      }
      verify_switch_pin: { Args: { p_pin: string }; Returns: boolean }
      visit_plan_request: {
        Args: {
          p_end_date?: string
          p_notes?: string
          p_service_id?: string
          p_start_date: string
          p_target_id: string
          p_target_type: string
          p_visit_time: string
          p_weekdays: number[]
        }
        Returns: Database["public"]["Tables"]["visit_plans"]["Row"]
      }
      visit_plan_respond: {
        Args: {
          p_accept: boolean
          p_note?: string
          p_plan_id: string
          p_price_per_visit?: number
        }
        Returns: Database["public"]["Tables"]["visit_plans"]["Row"]
      }
      visit_plan_set_status: {
        Args: { p_action: string; p_note?: string; p_plan_id: string }
        Returns: Database["public"]["Tables"]["visit_plans"]["Row"]
      }
      visit_plan_settings_save: {
        Args: {
          p_enabled: boolean
          p_note?: string
          p_target_id: string
          p_target_type: string
        }
        Returns: Database["public"]["Tables"]["visit_plan_settings"]["Row"]
      }
      visit_plan_update: {
        Args: {
          p_end_date?: string
          p_notes?: string
          p_plan_id: string
          p_visit_time: string
          p_weekdays: number[]
        }
        Returns: Database["public"]["Tables"]["visit_plans"]["Row"]
      }
      withdraw_proposal: {
        Args: { p_proposal_id: string }
        Returns: {
          broadcast_to_metoo: boolean
          created_at: string | null
          eta: string | null
          id: string
          is_boosted: boolean | null
          message: string | null
          price: number
          request_id: string | null
          responder_avatar: string | null
          responder_entity_id: string | null
          responder_name: string | null
          responder_tagline: string | null
          responder_type: string | null
          responder_user_id: string | null
          status: Database["public"]["Enums"]["proposal_status"] | null
        }
        SetofOptions: {
          from: "*"
          to: "proposals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      agreement_status:
        | "PENDING"
        | "ACTIVE"
        | "COMPLETED"
        | "CANCELLED"
        | "DISPUTED"
        | "DEPOSIT_PAID"
        | "IN_PROGRESS"
        | "REVIEW"
      business_operating_model:
        | "RETAIL_COMMERCE"
        | "FOOD_DINING_TAKEAWAY"
        | "SERVICE_APPOINTMENT"
        | "HEALTHCARE_CONSULT"
        | "FIELD_SERVICE_DISPATCH"
        | "BATCH_OR_SESSION"
        | "PROFESSIONAL_QUOTE"
        | "RETAIL_SHOWROOM"
      category_kind: "BUSINESS" | "SERVICE" | "BOTH"
      entity_status:
        | "DRAFT"
        | "PENDING"
        | "ACTIVE"
        | "REJECTED"
        | "SUSPENDED"
        | "DELETED"
      proposal_status: "SUBMITTED" | "ACCEPTED" | "REJECTED" | "WITHDRAWN"
      request_status:
        | "OPEN"
        | "IN_PROGRESS"
        | "AGREED"
        | "COMPLETED"
        | "CANCELLED"
        | "EXPIRED"
      stock_status: "IN_STOCK" | "OUT_OF_STOCK" | "LIMITED"
    }
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null
        geom: unknown
      }
      valid_detail: {
        valid: boolean | null
        reason: string | null
        location: unknown
      }
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agreement_status: [
        "PENDING",
        "ACTIVE",
        "COMPLETED",
        "CANCELLED",
        "DISPUTED",
        "DEPOSIT_PAID",
        "IN_PROGRESS",
        "REVIEW",
      ],
      business_operating_model: [
        "RETAIL_COMMERCE",
        "FOOD_DINING_TAKEAWAY",
        "SERVICE_APPOINTMENT",
        "HEALTHCARE_CONSULT",
        "FIELD_SERVICE_DISPATCH",
        "BATCH_OR_SESSION",
        "PROFESSIONAL_QUOTE",
        "RETAIL_SHOWROOM",
      ],
      category_kind: ["BUSINESS", "SERVICE", "BOTH"],
      entity_status: [
        "DRAFT",
        "PENDING",
        "ACTIVE",
        "REJECTED",
        "SUSPENDED",
        "DELETED",
      ],
      proposal_status: ["SUBMITTED", "ACCEPTED", "REJECTED", "WITHDRAWN"],
      request_status: [
        "OPEN",
        "IN_PROGRESS",
        "AGREED",
        "COMPLETED",
        "CANCELLED",
        "EXPIRED",
      ],
      stock_status: ["IN_STOCK", "OUT_OF_STOCK", "LIMITED"],
    },
  },
} as const
