import type { ContactEvent } from '@/lib/contacts/timeline';
import type { Contact } from '@/types';

/** GET /api/contacts/[id]/profile. null: an area this person may not open. */
export interface Profile {
  contact: Contact;
  tags: { id: string; name: string; color: string }[];
  fields: { id: string; name: string; value: string }[];
  notes: { id: string; text: string; at: string; by: string | null }[];
  deals: { id: string; title: string; value: number; currency: string | null; status: string | null; stage: { name: string; color: string } | null }[] | null;
  chat: {
    conversation: { id: string; unread_count: number | null; last_message_at: string | null; last_customer_message_at: string | null } | null;
    messages: { id: string; sender_type: string; content_type: string; content_text: string | null; status: string | null; created_at: string }[];
  } | null;
  journeys: { id: string; journey_id: string; name: string; status: string; entered_at: string; completed_at: string | null; next_run_at: string | null; steps_taken: number }[] | null;
  callbacks: { id: string; status: string; source: string | null; requested_at: string; scheduled_for: string | null; no_answer_count: number | null }[] | null;
  payments: { currency: string; plan: { total_price: number; plan: 'full' | 'advance' } | null; paid: number; balance: number | null; canDelete: boolean; customerSince: string | null } | null;
  timeline: ContactEvent[];
}
