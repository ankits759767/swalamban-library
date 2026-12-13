/** Full-page navigation: Google OAuth cannot run through `fetch`. */
export default function GoogleButton() {
  return (
    <div className="space-y-3">
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        href="/api/auth/google"
        aria-disabled="false"
        className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl bg-white text-slate-800 border border-[#4B5320]/30 font-bold text-sm shadow hover:bg-pink-50 transition"
      >
        <span className="font-extrabold text-[#4285F4]">G</span> Continue with Google
      </a>
      <div className="flex items-center gap-3 text-[11px] text-slate-600">
        <span className="h-px flex-1 bg-[#4B5320]/20" />
        or use email and password
        <span className="h-px flex-1 bg-[#4B5320]/20" />
      </div>
    </div>
  );
}