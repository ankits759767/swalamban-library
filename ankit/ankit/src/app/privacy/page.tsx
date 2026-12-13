import type { Metadata } from "next";
import BrandLogo from "@/components/brand/BrandLogo";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Privacy Policy | ${BRAND_NAME}`,
  description: `How ${BRAND_NAME} collects and uses personal information.`,
};

const sections: Array<{ title: string; body: string[] }> = [
  {
    title: "Information we collect",
    body: [
      "When you apply for admission we collect your name, father's or guardian's name, mobile number, email address, address, ID proof type and number, and an optional photograph.",
      "We also keep your seat, shift and hostel choices, fee and payment records (amount, date and the UPI transaction ID you give), and attendance check-in times.",
      "If you sign in with Google we receive your name and email address from Google. We do not receive your Google password or access your Google data beyond this.",
    ],
  },
  {
    title: "How we use it",
    body: [
      "To process your admission, allot your seat and hostel bed, issue your ID card and fee receipts, confirm payments, record attendance, and contact you about your membership.",
    ],
  },
  {
    title: "Sharing",
    body: [
      "We do not sell your information. It is stored in the academy's database and is visible only to authorised staff. It may be processed by the hosting and database providers the academy uses to run this website, and disclosed if the law requires it.",
    ],
  },
  {
    title: "Security and retention",
    body: [
      "Staff access is protected by sign-in and role-based permissions, and passwords are stored only as secure hashes. We keep records for as long as you are a member and for the period needed for accounts and legal purposes.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You may ask the academy to correct your details or to delete your record where the law allows. Please contact the academy reception using the phone number or address shown on the home page.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl app-surface-elevated rounded-3xl p-6 sm:p-10 space-y-6">
        <div className="flex items-center gap-4">
          <BrandLogo size={52} />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Privacy Policy</h1>
            <p className="text-sm text-slate-600">{BRAND_NAME}</p>
          </div>
        </div>
        {sections.map((section) => (
          <section key={section.title} className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="text-sm leading-relaxed text-slate-700">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-block text-sm font-bold text-[#4B5320] hover:underline">
          ← Back to home
        </a>
      </div>
    </main>
  );
}
