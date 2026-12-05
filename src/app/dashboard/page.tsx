'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { QRCodeCanvas } from 'qrcode.react';
import {
  QrCode, MessageSquare, Palette, CreditCard, Download, Eye, EyeOff,
  Edit3, Trash2, LogOut, ExternalLink, Upload, Check, X, Phone, Star,
  Image as ImageIcon, Sparkles, Clock, CheckCircle2, XCircle, ShieldAlert
} from 'lucide-react';

const PRESET_FRAMES = [
  { id: 'none', name: 'Tanpa Bingkai', url: '' },
  { id: 'gold-luxe', name: 'Gold Modern Border', url: 'preset:gold' },
  { id: 'neon-cyber', name: 'Neon Cyber Gradient', url: 'preset:neon' },
  { id: 'polaroid-clean', name: 'Classic Polaroid White', url: 'preset:polaroid' },
];

type TabKey = 'qr' | 'reviews' | 'theme' | 'billing';

export default function TenderDashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [tenderData, setTenderData] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [globalSettings, setGlobalSettings] = useState<any>({
    subscription_qris_url: '',
    monthly_price: 25000,
  });

  const [activeTab, setActiveTab] = useState<TabKey>('qr');
  const [publicUrl, setPublicUrl] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Edit komentar
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editComment, setEditComment] = useState('');

  // Pengaturan tema & bingkai
  const [theme, setTheme] = useState<any>({
    logo_url: '',
    header_title: 'Bagikan Momen & Ulasanmu!',
    header_subtitle: 'Ambil foto kece dengan bingkai spesial kami dan tinggalkan ulasanmu.',
    primary_color: '#38bdf8',
    bg_color: '#0f172a',
    card_style: 'glass',
    active_frame_url: '',
    require_photo: false,
  });
  const [savingTheme, setSavingTheme] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Form perpanjangan langganan & upload bukti QRIS
  const [monthsToBuy, setMonthsToBuy] = useState(1);
  const [uploadingProof, setUploadingProof] = useState(false);

  const qrRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raw = localStorage.getItem('reyyztore_session');
    if (!raw) {
      router.push('/login');
      return;
    }
    const parsed = JSON.parse(raw);
    if (parsed.role === 'admin') {
      router.push('/admin');
      return;
    }
    setSession(parsed);
    if (typeof window !== 'undefined') {
      setPublicUrl(`${window.location.origin}/t/${parsed.slug}`);
    }
    loadAllData(parsed.id);

    const channel = supabase
      .channel(`tender-realtime-${parsed.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reviews', filter: `tender_id=eq.${parsed.id}` },
        () => loadReviewsOnly(parsed.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subscription_payments', filter: `tender_id=eq.${parsed.id}` },
        () => loadAllData(parsed.id)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [router]);

  const loadAllData = async (tenderId: string) => {
    const { data: tData } = await supabase.from('tenders').select('*').eq('id', tenderId).single();
    if (tData) {
      setTenderData(tData);
      if (tData.theme_config) setTheme((prev: any) => ({ ...prev, ...tData.theme_config }));
    }

    const { data: sData } = await supabase.from('global_settings').select('*').eq('id', 1).single();
    if (sData) setGlobalSettings((prev: any) => ({ ...prev, ...sData }));

    const { data: pData } = await supabase
      .from('subscription_payments')
      .select('*')
      .eq('tender_id', tenderId)
      .order('created_at', { ascending: false });
    if (pData) setPayments(pData);

    loadReviewsOnly(tenderId);
  };

  const loadReviewsOnly = async (tenderId: string) => {
    const { data: rData } = await supabase
      .from('reviews')
      .select('*')
      .eq('tender_id', tenderId)
      .order('created_at', { ascending: false });
    if (rData) setReviews(rData);
  };

  const downloadQR = () => {
    const canvas = qrRef.current?.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `QR-${session?.slug || 'stand'}.png`;
    a.click();
  };

  const toggleVisibility = async (id: string, current: boolean) => {
    await supabase.from('reviews').update({ is_visible: !current }).eq('id', id);
    loadReviewsOnly(session.id);
  };

  const saveEditedComment = async (id: string) => {
    await supabase.from('reviews').update({ comment: editComment }).eq('id', id);
    setEditingId(null);
    loadReviewsOnly(session.id);
  };

  const deleteReview = async (id: string) => {
    if (!confirm('Hapus permanen ulasan dan foto ini?')) return;
    await supabase.from('reviews').delete().eq('id', id);
    loadReviewsOnly(session.id);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, target: 'logo' | 'frame') => {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    setUploadingAsset(true);
    const bucket = target === 'logo' ? 'assets' : 'frames';
    const fileName = `${session.slug}-${target}-${Date.now()}.${file.name.split('.').pop()}`;
    const { error } = await supabase.storage.from(bucket).upload(fileName, file);
    if (!error) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);
      if (target === 'logo') {
        setTheme({ ...theme, logo_url: data.publicUrl });
      } else {
        setTheme({ ...theme, active_frame_url: data.publicUrl });
      }
    }
    setUploadingAsset(false);
  };

  const saveThemeConfig = async () => {
    if (!session) return;
    setSavingTheme(true);
    const { error } = await supabase
      .from('tenders')
      .update({ theme_config: theme })
      .eq('id', session.id);
    setSavingTheme(false);
    if (!error) alert('Tampilan & Bingkai halaman pelanggan berhasil diperbarui secara real-time!');
  };

  // Upload Bukti Transfer QRIS Langganan -> Kirim ke Antrean Approve Admin
  const handleUploadPaymentProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    setUploadingProof(true);

    const fileName = `proof-${session.slug}-${Date.now()}.${file.name.split('.').pop() || 'jpg'}`;
    const { error: upErr } = await supabase.storage
      .from('assets')
      .upload(fileName, file, { upsert: true, contentType: file.type });

    if (upErr) {
      alert('Gagal upload bukti bayar: ' + upErr.message);
      setUploadingProof(false);
      return;
    }

    const { data } = supabase.storage.from('assets').getPublicUrl(fileName);
    const totalAmount = Number(globalSettings.monthly_price || 25000) * monthsToBuy;

    const { error: dbErr } = await supabase.from('subscription_payments').insert({
      tender_id: session.id,
      amount: totalAmount,
      months: monthsToBuy,
      proof_url: data.publicUrl,
      status: 'pending',
    });

    setUploadingProof(false);
    if (dbErr) {
      alert('Foto terupload, namun gagal mencatat transaksi: ' + dbErr.message);
    } else {
      alert('Bukti pembayaran berhasil dikirim! Admin Reyyztore akan segera melakukan ACC.');
      loadAllData(session.id);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('reyyztore_session');
    router.push('/login');
  };

  if (!tenderData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center text-white/70 text-sm">
        Memuat Dashboard Stand...
      </div>
    );
  }

  const visibleCount = reviews.filter((r) => r.is_visible).length;
  const photoCount = reviews.filter((r) => r.photo_url).length;
  const daysLeft = tenderData.subscription_expires_at
    ? Math.ceil((new Date(tenderData.subscription_expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : 0;
  const hasPendingPayment = payments.some((p) => p.status === 'pending');

  const navItems: { id: TabKey; label: string; icon: any; badge?: string }[] = [
    { id: 'qr', label: 'QR Code Stand', icon: QrCode },
    { id: 'reviews', label: 'Ulasan & Foto', icon: MessageSquare, badge: `${reviews.length}` },
    { id: 'theme', label: 'Edit Tampilan', icon: Palette },
    { id: 'billing', label: 'Langganan QRIS', icon: CreditCard, badge: daysLeft <= 5 ? '!' : undefined },
  ];

  // Kelas utilitas kaca seragam untuk semua elemen & tombol
  const glassCard = 'bg-white/10 border border-white/20 backdrop-blur-2xl shadow-2xl';
  const glassButton =
    'bg-white/15 hover:bg-white/25 active:scale-95 border border-white/25 backdrop-blur-xl text-white font-bold transition-all shadow-lg';
  const glassInput =
    'w-full px-4 py-3 bg-white/10 border border-white/20 backdrop-blur-xl rounded-2xl text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-cyan-300 transition';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white relative overflow-x-hidden pb-24">
      <style jsx global>{`
        @keyframes riseIn {
          from { opacity: 0; transform: translateY(14px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .rise-in {
          animation: riseIn 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
      `}</style>

      {/* Ambient Glass Glows */}
      <div className="fixed -top-28 -left-24 w-96 h-96 bg-indigo-500/25 rounded-full blur-[130px] pointer-events-none" />
      <div className="fixed top-1/3 -right-24 w-96 h-96 bg-cyan-500/20 rounded-full blur-[130px] pointer-events-none" />
      <div className="fixed bottom-0 left-1/3 w-80 h-80 bg-fuchsia-500/15 rounded-full blur-[130px] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 pt-6 relative z-10 space-y-6">
        {/* Top Glass Header */}
        <header className={`rise-in flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl ${glassCard}`}>
          <div className="flex items-center gap-3.5">
            {theme.logo_url ? (
              <img
                src={theme.logo_url}
                alt="Logo"
                className="w-12 h-12 rounded-2xl object-cover border border-white/25 shadow-lg"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xl flex items-center justify-center text-lg font-black text-cyan-300 shadow-lg">
                {tenderData.business_name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <span className="text-[11px] uppercase tracking-wider font-bold text-cyan-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Dashboard Pemilik Stand
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">{tenderData.business_name}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href={`/t/${tenderData.slug}`}
              target="_blank"
              rel="noreferrer"
              className={`px-4 py-2.5 rounded-2xl text-xs flex items-center justify-center gap-1.5 ${glassButton}`}
            >
              <ExternalLink className="w-3.5 h-3.5 text-cyan-300" /> Buka Web Pelanggan
            </a>
            <button
              onClick={handleLogout}
              title="Keluar"
              className="p-2.5 rounded-2xl bg-white/10 hover:bg-rose-500/30 border border-white/20 backdrop-blur-xl text-white/80 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Peringatan Masa Aktif Hampir Habis / Expired */}
        {daysLeft <= 5 && (
          <div className="rise-in p-4 rounded-3xl bg-amber-400/15 border border-amber-300/30 backdrop-blur-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0" />
              <p className="text-xs text-white/90">
                {daysLeft > 0
                  ? `Masa aktif langganan stand Anda tersisa ${daysLeft} hari lagi.`
                  : 'Masa aktif langganan stand Anda telah habis. Segera perpanjang agar halaman QR tetap aktif.'}
              </p>
            </div>
            <button
              onClick={() => setActiveTab('billing')}
              className={`px-4 py-2 rounded-2xl text-xs shrink-0 ${glassButton} bg-amber-400/25 border-amber-300/40`}
            >
              Perpanjang Sekarang
            </button>
          </div>
        )}

        {/* Glass Pill Navigation */}
        <nav className="rise-in flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar" style={{ animationDelay: '0.06s' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold whitespace-nowrap border backdrop-blur-2xl transition-all ${
                  isActive
                    ? 'bg-white/30 border-white/50 text-white shadow-xl scale-[1.02]'
                    : 'bg-white/10 border-white/15 text-white/70 hover:bg-white/20'
                }`}
              >
                <Icon className="w-4 h-4 text-cyan-300" />
                <span>{item.label}</span>
                {item.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-white/20 border border-white/25 text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 4 Glass Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: 'Total Ulasan', value: `${reviews.length}`, sub: 'Real-time', onClick: () => setActiveTab('reviews') },
            { label: 'Ulasan + Foto', value: `${photoCount}`, sub: 'Galeri Pelanggan', onClick: () => setActiveTab('reviews') },
            { label: 'Tampil Publik', value: `${visibleCount}`, sub: `${reviews.length - visibleCount} Hidden`, onClick: () => setActiveTab('reviews') },
            {
              label: 'Masa Aktif',
              value: daysLeft > 0 ? `${daysLeft} Hari` : 'Expired',
              sub: 'Langganan Bulanan',
              onClick: () => setActiveTab('billing'),
            },
          ].map((stat, i) => (
            <div
              key={stat.label}
              onClick={stat.onClick}
              className={`rise-in cursor-pointer p-4 sm:p-5 rounded-3xl ${glassCard} hover:bg-white/15 hover:scale-[1.02] active:scale-95 transition`}
              style={{ animationDelay: `${0.1 + i * 0.05}s` }}
            >
              <p className="text-xl sm:text-2xl font-extrabold tracking-tight">{stat.value}</p>
              <p className="text-[11px] text-white/70 font-semibold mt-1">{stat.label}</p>
              <p className="text-[10px] text-cyan-300/80 mt-0.5">{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* TAB 1: QR CODE STAND */}
        {activeTab === 'qr' && (
          <div className={`max-w-md mx-auto rounded-[2rem] p-7 text-center space-y-5 rise-in ${glassCard}`}>
            <div>
              <h2 className="text-lg font-extrabold">QR Code {tenderData.business_name}</h2>
              <p className="text-xs text-white/65 mt-1">
                Cetak atau tempel QR ini di meja kasir agar pelanggan dapat memberi rating & foto
              </p>
            </div>

            <div ref={qrRef} className="bg-white/95 p-5 rounded-3xl inline-block shadow-2xl border border-white/40">
              {publicUrl && <QRCodeCanvas value={publicUrl} size={220} level="H" includeMargin={true} />}
            </div>

            <div className="p-3 bg-white/10 border border-white/20 backdrop-blur-xl rounded-2xl text-xs font-mono text-cyan-300 break-all">
              {publicUrl}
            </div>

            <button
              onClick={downloadQR}
              className={`w-full py-3.5 rounded-2xl text-xs flex items-center justify-center gap-2 ${glassButton} bg-white/20`}
            >
              <Download className="w-4 h-4 text-cyan-300" /> Download QR Code (PNG)
            </button>
          </div>
        )}

        {/* TAB 2: MODERASI ULASAN & FOTO */}
        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rise-in">
            {reviews.length === 0 ? (
              <div className={`col-span-full p-10 rounded-3xl text-center text-xs text-white/60 ${glassCard}`}>
                Belum ada ulasan atau foto dari pelanggan.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`rounded-3xl p-5 flex flex-col justify-between gap-4 ${glassCard} ${
                    !rev.is_visible ? 'opacity-65 border-amber-300/35' : ''
                  }`}
                >
                  <div className="flex gap-4">
                    {rev.photo_url && (
                      <img
                        src={rev.photo_url}
                        alt="Foto Pelanggan"
                        onClick={() => setPreviewPhoto(rev.photo_url)}
                        className="w-24 h-24 object-cover rounded-2xl border border-white/25 cursor-zoom-in shrink-0 hover:scale-105 transition"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300 bg-white/10 border border-white/15 px-2.5 py-0.5 rounded-full">
                          <Phone className="w-3 h-3" /> {rev.whatsapp_number}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            rev.is_visible
                              ? 'bg-emerald-400/15 border-emerald-300/30 text-emerald-200'
                              : 'bg-amber-400/15 border-amber-300/30 text-amber-200'
                          }`}
                        >
                          {rev.is_visible ? 'Tampil' : 'Hidden'}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 text-amber-300 my-1.5">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-amber-300" />
                        ))}
                      </div>

                      {editingId === rev.id ? (
                        <div className="space-y-2 mt-2">
                          <textarea
                            rows={2}
                            value={editComment}
                            onChange={(e) => setEditComment(e.target.value)}
                            className={glassInput}
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => saveEditedComment(rev.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${glassButton} bg-emerald-400/20 border-emerald-300/30`}
                            >
                              <Check className="w-3 h-3" /> Simpan
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${glassButton}`}
                            >
                              <X className="w-3 h-3" /> Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-white/85 break-words leading-relaxed">{rev.comment}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/15 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-white/50">
                      {new Date(rev.created_at).toLocaleDateString('id-ID')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleVisibility(rev.id, rev.is_visible)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 ${glassButton}`}
                      >
                        {rev.is_visible ? (
                          <>
                            <EyeOff className="w-3 h-3" /> Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" /> Show
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(rev.id);
                          setEditComment(rev.comment);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 ${glassButton}`}
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        onClick={() => deleteReview(rev.id)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/35 border border-white/20 backdrop-blur-xl text-rose-200 text-[11px] font-bold flex items-center gap-1 transition"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: EDIT TAMPILAN & BINGKAI */}
        {activeTab === 'theme' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 rise-in">
            <div className={`rounded-3xl p-6 space-y-4 ${glassCard}`}>
              <h2 className="font-extrabold text-base">Edit Tampilan & Bingkai Kamera</h2>

              <div>
                <label className="block text-[11px] font-bold text-white/70 mb-1.5">Logo Stand / Usaha</label>
                <div className="flex items-center gap-3">
                  {theme.logo_url && (
                    <img
                      src={theme.logo_url}
                      alt="Logo"
                      className="w-12 h-12 rounded-2xl object-cover border border-white/25"
                    />
                  )}
                  <label className={`px-4 py-2.5 rounded-2xl text-xs cursor-pointer flex items-center gap-2 ${glassButton}`}>
                    <Upload className="w-4 h-4 text-cyan-300" />
                    {uploadingAsset ? 'Mengunggah...' : 'Upload Logo'}
                    <input type="file" accept="image/*" onChange={(e) => handleUploadFile(e, 'logo')} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-white/70 mb-1">Judul Halaman Pelanggan</label>
                <input
                  type="text"
                  value={theme.header_title}
                  onChange={(e) => setTheme({ ...theme, header_title: e.target.value })}
                  className={glassInput}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-white/70 mb-1">Sub-judul Sambutan</label>
                <textarea
                  rows={2}
                  value={theme.header_subtitle}
                  onChange={(e) => setTheme({ ...theme, header_subtitle: e.target.value })}
                  className={glassInput}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-white/70 mb-1">Warna Aksen</label>
                  <div className="flex items-center gap-2 bg-white/10 border border-white/20 backdrop-blur-xl p-2 rounded-2xl">
                    <input
                      type="color"
                      value={theme.primary_color}
                      onChange={(e) => setTheme({ ...theme, primary_color: e.target.value })}
                      className="w-8 h-8 rounded-xl cursor-pointer bg-transparent border-0"
                    />
                    <span className="text-xs font-mono text-white/80">{theme.primary_color}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-white/70 mb-1">Warna Latar</label>
                  <div className="flex items-center gap-2 bg-white/10 border border-white/20 backdrop-blur-xl p-2 rounded-2xl">
                    <input
                      type="color"
                      value={theme.bg_color}
                      onChange={(e) => setTheme({ ...theme, bg_color: e.target.value })}
                      className="w-8 h-8 rounded-xl cursor-pointer bg-transparent border-0"
                    />
                    <span className="text-xs font-mono text-white/80">{theme.bg_color}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/15">
                <label className="block text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider">
                  Bingkai Foto Kamera
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PRESET_FRAMES.map((pf) => (
                    <button
                      key={pf.id}
                      type="button"
                      onClick={() => setTheme({ ...theme, active_frame_url: pf.url })}
                      className={`p-3 rounded-2xl text-xs text-left border backdrop-blur-xl transition ${
                        theme.active_frame_url === pf.url
                          ? 'bg-white/25 border-white/50 text-white font-bold shadow-lg'
                          : 'bg-white/10 border-white/15 text-white/65 hover:bg-white/15'
                      }`}
                    >
                      {pf.name}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-white/30 hover:border-cyan-300 bg-white/5 hover:bg-white/10 backdrop-blur-xl rounded-2xl cursor-pointer text-xs font-bold transition">
                  <ImageIcon className="w-4 h-4 text-cyan-300" />
                  Upload Bingkai Custom (PNG Transparan)
                  <input type="file" accept="image/png" onChange={(e) => handleUploadFile(e, 'frame')} className="hidden" />
                </label>
              </div>

              <button
                onClick={saveThemeConfig}
                disabled={savingTheme}
                className={`w-full py-3.5 rounded-2xl text-xs ${glassButton} bg-white/25`}
              >
                {savingTheme ? 'Menyimpan...' : 'Simpan & Terapkan ke Web Pelanggan'}
              </button>
            </div>

            {/* Live Preview */}
            <div className={`rounded-3xl p-6 ${glassCard}`}>
              <p className="text-[11px] font-bold text-white/60 uppercase tracking-wider mb-3">Live Preview Pelanggan</p>
              <div
                style={{ backgroundColor: theme.bg_color }}
                className="rounded-3xl p-6 border border-white/20 min-h-[430px] flex flex-col items-center text-center shadow-inner"
              >
                {theme.logo_url && (
                  <img src={theme.logo_url} alt="Logo" className="w-16 h-16 rounded-2xl object-cover mb-3 shadow-lg border border-white/20" />
                )}
                <h3 className="text-lg font-extrabold text-white">{theme.header_title}</h3>
                <p className="text-xs text-white/75 mt-1 max-w-xs">{theme.header_subtitle}</p>
                <div className="w-full mt-6 p-4 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 text-left space-y-3">
                  <div className="h-28 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-xs text-white/70">
                    Kamera + Bingkai Aktif
                  </div>
                  <div className="h-9 rounded-xl bg-white/10 border border-white/15 px-3 flex items-center text-xs text-white/50">
                    Nomor WhatsApp
                  </div>
                  <button
                    type="button"
                    style={{ backgroundColor: theme.primary_color }}
                    className="w-full py-2.5 rounded-xl text-xs font-extrabold text-white shadow-lg"
                  >
                    Kirim Ulasan
                  </button>
                </div>
                <div className="mt-auto pt-6 text-[11px] text-white/50">layout by reyyztore</div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LANGGANAN BULANAN & UPLOAD BUKTI QRIS */}
        {activeTab === 'billing' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 rise-in">
            {/* Kartu Pembayaran QRIS */}
            <div className={`rounded-3xl p-6 space-y-4 ${glassCard}`}>
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-base">Perpanjang Langganan Bulanan</h2>
                <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold text-cyan-300">
                  Sisa: {daysLeft > 0 ? `${daysLeft} Hari` : '0 Hari'}
                </span>
              </div>

              <p className="text-xs text-white/70">
                Scan QRIS di bawah ini sesuai pilihan durasi langganan, lalu unggah foto bukti transfer untuk di-ACC admin.
              </p>

              {/* Pilihan Durasi Bulan */}
              <div className="grid grid-cols-3 gap-2">
                {[1, 3, 6].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMonthsToBuy(m)}
                    className={`p-3 rounded-2xl border backdrop-blur-xl text-center transition ${
                      monthsToBuy === m
                        ? 'bg-white/25 border-white/50 text-white shadow-lg'
                        : 'bg-white/10 border-white/15 text-white/65 hover:bg-white/15'
                    }`}
                  >
                    <p className="text-xs font-extrabold">{m} Bulan</p>
                    <p className="text-[10px] text-cyan-300 mt-0.5">
                      Rp {(Number(globalSettings.monthly_price || 25000) * m).toLocaleString('id-ID')}
                    </p>
                  </button>
                ))}
              </div>

              {/* Gambar QRIS Pembayaran dari Super Admin */}
              {globalSettings.subscription_qris_url ? (
                <div className="bg-white/95 p-4 rounded-3xl w-56 mx-auto shadow-2xl border border-white/40 text-center">
                  <img
                    src={globalSettings.subscription_qris_url}
                    alt="QRIS Pembayaran Reyyztore"
                    className="w-full h-auto rounded-2xl"
                  />
                  <p className="text-[11px] font-extrabold text-slate-900 mt-2">
                    Total: Rp {(Number(globalSettings.monthly_price || 25000) * monthsToBuy).toLocaleString('id-ID')}
                  </p>
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-white/10 border border-white/15 text-center text-xs text-white/60">
                  QRIS pembayaran belum diatur oleh Admin. Silakan hubungi Admin Reyyztore.
                </div>
              )}

              {/* Tombol Glass Upload Bukti Transfer */}
              <label
                className={`flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl cursor-pointer text-xs ${glassButton} bg-white/20`}
              >
                <Upload className="w-4 h-4 text-cyan-300" />
                {uploadingProof
                  ? 'Mengirim Bukti Pembayaran...'
                  : hasPendingPayment
                  ? 'Upload Bukti Tambahan (Menunggu ACC)'
                  : 'Upload Foto Bukti Pembayaran QRIS'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingProof}
                  onChange={handleUploadPaymentProof}
                  className="hidden"
                />
              </label>
            </div>

            {/* Riwayat Status Approval Pembayaran */}
            <div className={`rounded-3xl p-6 space-y-4 ${glassCard}`}>
              <h2 className="font-extrabold text-base">Riwayat Pembayaran & Status ACC</h2>
              {payments.length === 0 ? (
                <p className="text-xs text-white/55 py-8 text-center">
                  Belum ada riwayat transaksi perpanjangan langganan.
                </p>
              ) : (
                <div className="space-y-3">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xl flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={p.proof_url}
                          alt="Bukti"
                          onClick={() => setPreviewPhoto(p.proof_url)}
                          className="w-12 h-12 rounded-xl object-cover border border-white/20 cursor-zoom-in"
                        />
                        <div>
                          <p className="text-xs font-extrabold">
                            Rp {Number(p.amount).toLocaleString('id-ID')} ({p.months || 1} Bulan)
                          </p>
                          <p className="text-[10px] text-white/55 mt-0.5">
                            {new Date(p.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 border ${
                          p.status === 'approved'
                            ? 'bg-emerald-400/20 border-emerald-300/30 text-emerald-200'
                            : p.status === 'rejected'
                            ? 'bg-rose-400/20 border-rose-300/30 text-rose-200'
                            : 'bg-amber-400/20 border-amber-300/30 text-amber-200'
                        }`}
                      >
                        {p.status === 'approved' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" /> ACC Aktif
                          </>
                        ) : p.status === 'rejected' ? (
                          <>
                            <XCircle className="w-3 h-3" /> Ditolak
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3" /> Menunggu ACC
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <footer className="text-center text-[11px] text-white/40 pt-4">
          layout by reyyztore
        </footer>
      </div>

      {/* Lightbox Preview Foto */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <img
            src={previewPhoto}
            alt="Preview"
            className="max-w-full max-h-[85vh] rounded-3xl border border-white/25 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
