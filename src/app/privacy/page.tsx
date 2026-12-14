import Link from 'next/link';

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-[680px] bg-[#051214] px-5 py-10 text-zinc-200">
      <Link href="/" className="text-xs font-bold text-[#64F7B8]">
        ← Kembali ke NalarPlay
      </Link>
      <h1 className="mt-4 text-2xl font-black text-white">Kebijakan Privasi NalarPlay</h1>
      <p className="mt-1 text-xs text-zinc-400">Terakhir diperbarui: Desember 2026</p>

      <div className="mt-6 space-y-4 text-sm leading-relaxed">
        <p>
          NalarPlay (<strong>https://nalarplay.tech</strong>) menghormati privasi setiap pemain dan
          kreator. Dokumen ini menjelaskan bagaimana kami mengelola data akun saat Anda masuk
          menggunakan Google OAuth.
        </p>
        <h2 className="text-base font-bold text-white">1. Data yang Dikumpulkan</h2>
        <p>
          Saat Anda menautkan akun Google, kami hanya menerima informasi profil dasar berupa alamat
          email, nama tampilan, dan foto profil untuk keperluan autentikasi akun, penyimpanan progres
          permainan (Cloud Save), dompet koin/diamond, serta verifikasi kreator game.
        </p>
        <h2 className="text-base font-bold text-white">2. Penggunaan & Keamanan Data</h2>
        <p>
          Data Anda tidak pernah dijual kepada pihak ketiga. Seluruh komunikasi dan penyimpanan data
          dilindungi menggunakan enkripsi HTTPS serta kebijakan keamanan basis data terkelola.
        </p>
        <h2 className="text-base font-bold text-white">3. Kontak</h2>
        <p>
          Untuk pertanyaan terkait privasi atau penghapusan data akun, hubungi tim kami melalui
          email: <strong>nalarplays@gmail.com</strong>.
        </p>
      </div>
    </main>
  );
}
