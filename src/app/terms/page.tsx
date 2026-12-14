import Link from 'next/link';

export default function TermsOfServicePage() {
  return (
    <main className="mx-auto min-h-screen max-w-[680px] bg-[#051214] px-5 py-10 text-zinc-200">
      <Link href="/" className="text-xs font-bold text-[#64F7B8]">
        ← Kembali ke NalarPlay
      </Link>
      <h1 className="mt-4 text-2xl font-black text-white">Ketentuan Layanan NalarPlay</h1>
      <p className="mt-1 text-xs text-zinc-400">Terakhir diperbarui: Desember 2026</p>

      <div className="mt-6 space-y-4 text-sm leading-relaxed">
        <p>
          Dengan mengakses portal <strong>https://nalarplay.tech</strong>, Anda menyetujui ketentuan
          penggunaan layanan portal permainan dan studio kreator NalarPlay.
        </p>
        <h2 className="text-base font-bold text-white">1. Akun Pengguna</h2>
        <p>
          Pengguna bertanggung jawab penuh atas keamanan akun Google yang ditautkan dan dilarang
          melakukan eksploitasi celah sistem, manipulasi saldo, maupun pengiriman konten melanggar
          hukum.
        </p>
        <h2 className="text-base font-bold text-white">2. Konten Kreator & Developer</h2>
        <p>
          Kreator yang mengunggah build game melalui NalarPlay Developer Studio menjamin bahwa karya
          yang diunggah tidak melanggar hak cipta pihak lain dan aman dijalankan di browser.
        </p>
        <h2 className="text-base font-bold text-white">3. Hubungi Kami</h2>
        <p>
          Pertanyaan lebih lanjut dapat dikirimkan ke <strong>nalarplays@gmail.com</strong>.
        </p>
      </div>
    </main>
  );
}
