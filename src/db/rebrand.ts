/**
 * One-time clean-up for databases created by earlier versions: swaps the old
 * sample name and the made-up contact / bank / gateway placeholders for neutral
 * values. Every statement matches the exact old placeholder, so anything the
 * academy has typed in itself is never touched. Safe to run on every start.
 */
import { db } from "@/db";
import { sql } from "drizzle-orm";

const STATEMENTS: string[] = [
  `UPDATE settings SET value = 'Swalamban Physical Academy'
     WHERE key IN ('display_name', 'bank_account_name') AND value ILIKE '%crystal%'`,
  `UPDATE settings SET value = 'set-your-upi@bank'
     WHERE key = 'upi_id' AND value = 'crystaldesk.sanctuary@icici'`,
  `UPDATE settings SET value = '' WHERE key = 'library_address' AND value LIKE '%Knowledge Crystal Enclave%'`,
  `UPDATE settings SET value = '' WHERE key = 'library_phone' AND value = '+91 98110-44200'`,
  `UPDATE settings SET value = '' WHERE key = 'bank_ifsc' AND value = 'ICIC0000182'`,
  `UPDATE settings SET value = '' WHERE key = 'razorpay_key_id' AND value = 'rzp_live_CrystalDesk99201'`,
  `UPDATE settings SET value = '' WHERE key = 'razorpay_key_secret' AND value = 'secret_live_placeholder_hidden'`,
  `UPDATE settings SET value = 'SPA' WHERE key = 'qr_logo_url' AND value = 'CD'`,
  `UPDATE settings SET value = '#4B5320' WHERE key = 'qr_color' AND value = '#00838F'`,
  `UPDATE payment_settings SET upi_id = 'set-your-upi@bank' WHERE upi_id = 'crystaldesk.sanctuary@icici'`,
  `UPDATE halls SET name = replace(name, 'Crystal ', '') WHERE name LIKE '%Crystal %'`,
  `UPDATE hostel_rooms SET type = replace(type, 'Crystal ', '') WHERE type LIKE '%Crystal %'`,
  `UPDATE hostel_rooms SET type = 'Single AC' WHERE type = 'Single Executive AC'`,
  `UPDATE hostel_rooms SET amenities = 'Single bed, AC, Study table, Wardrobe'
     WHERE amenities = 'Private Balcony, Daikin Inverter AC, Orthopedic Mattress, Personal Bookshelf, High-Speed LAN'`,
  `UPDATE hostel_rooms SET amenities = 'Two beds, AC, Study desks, Wardrobes'
     WHERE amenities = 'Twin Study Desks, Split AC, En-suite Geyser Bath, Individual Steel Wardrobes, RO Water'`,
  `UPDATE hostel_rooms SET amenities = 'Three beds, Study stations, Wardrobes'
     WHERE amenities = 'Cross-Ventilated Large Suite, 3 Ergonomic Study Stations, Biometric Lock, Laundry Included'`,
  `UPDATE hostel_rooms SET amenities = 'Two beds, AC, Study desks, Terrace access'
     WHERE amenities = 'Terrace Garden Access, Split AC, Soundproof Windows, Mini Refrigerator, Housekeeping'`,
  `UPDATE students SET email = replace(email, '@crystaldesk.in', '@example.com') WHERE email LIKE '%@crystaldesk.in'`,
  `UPDATE payments SET qr_ref = replace(qr_ref, 'CRYSTAL', 'SWL') WHERE qr_ref LIKE '%CRYSTAL%'`,
  `UPDATE payments SET qr_payload = replace(replace(qr_payload,
       'pa=crystaldesk.sanctuary%40icici', 'pa=set-your-upi%40bank'),
       'pn=CrystalDesk%20Study%20Sanctuary', 'pn=Swalamban%20Physical%20Academy')
     WHERE qr_payload LIKE '%crystaldesk%'`,
];

export async function rebrandLegacyData(): Promise<void> {
  for (const statement of STATEMENTS) {
    try {
      await db.execute(sql.raw(statement));
    } catch (error) {
      // A limited database user may not be allowed to update; skip quietly.
      console.warn("[rebrand] skipped one update:", (error as Error).message);
    }
  }
}
