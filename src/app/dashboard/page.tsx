'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { QRCodeCanvas } from 'qrcode.react';
import {
  QrCode, MessageSquare, Palette, CreditCard, Download, Eye, EyeOff,
  Edit3, Trash2, LogOut, ExternalLink, Upload, Check, X, Phone, Star,
  Image as ImageIcon, Clock, CheckCircle2, XCircle, ShieldAlert
} from 'lucide-react';

const BG_IMAGE = '';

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

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editComment, setEditComment] = useState('');

  const [theme, setTheme] = useState<any>({
    logo_url: '',
    header_title: 'Bagikan Momen & Ulasanmu!',
    header_subtitle: 'Ambil foto kece dengan bingkai spesial kami dan tinggalkan ulasanmu.',
    primary_color: '#6b4c3a',
    bg_color: '#d6c7bd',
    card_style: 'glass',
    active_frame_url: '',
    require_photo: false,
  });
  const [savingTheme, setSavingTheme] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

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
    if (!error) alert('Tampilan & Bingkai halaman pelanggan berhasil diperbarui!');
  };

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
      <div className="min-h-screen relative flex items-center justify-center text-[#3a2820] text-sm font-semibold">
        <Room />
        <div className="relative z-10 px-6 py-4 rounded-3xl bg-white/45 backdrop-blur-2xl border border-white/60 shadow-xl">
          Memuat Dashboard Stand...
        </div>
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
    { id: 'qr', label: 'QR Stand', icon: QrCode },
    { id: 'reviews', label: 'Ulasan & Foto', icon: MessageSquare, badge: `${reviews.length}` },
    { id: 'theme', label: 'Tampilan', icon: Palette },
    { id: 'billing', label: 'Langganan', icon: CreditCard, badge: daysLeft <= 5 ? '!' : undefined },
  ];

  // Ultra-smooth spatial glass styles
  const spatialGlass =
    'bg-white/45 backdrop-blur-2xl border border-white/65 shadow-[0_12px_40px_rgba(45,31,24,0.12)] transition-all duration-300';
  const glassPillBtn =
    'bg-white/55 hover:bg-white/80 active:scale-[0.97] border border-white/75 backdrop-blur-xl text-[#2d1f18] font-bold shadow-[0_4px_16px_rgba(45,31,24,0.08)] transition-all duration-300';
  const glassInput =
    'w-full px-4 py-3 bg-white/50 focus:bg-white/80 border border-white/70 backdrop-blur-xl rounded-2xl text-xs text-[#2d1f18] placeholder:text-[#785a4b]/60 focus:outline-none focus:ring-2 focus:ring-[#6b4c3a]/30 transition-all duration-300';

  return (
    <div className="min-h-screen relative overflow-x-hidden text-[#2d1f18] pb-24 selection:bg-[#6b4c3a] selection:text-white">
      <style jsx global>{`
        @keyframes smoothFloat {
          from { opacity: 0; transform: translateY(16px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .smooth-in {
          animation: smoothFloat 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
      `}</style>

      {/* Architectural Room Background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <Room />
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 relative z-10 space-y-5">
        {/* Top Spatial Header dengan Logo Proporsional di Semua HP */}
        <header className={`smooth-in flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-[2rem] ${spatialGlass}`}>
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 aspect-square shrink-0 rounded-2xl bg-white/75 border border-white/90 shadow-md p-1.5 flex items-center justify-center overflow-hidden">
              {theme.logo_url ? (
                <img
                  src={theme.logo_url}
                  alt={tenderData.business_name}
                  className="w-full h-full object-contain rounded-xl"
                />
              ) : (
                <span className="text-lg sm:text-xl font-black text-[#4a3126]">
                  {tenderData.business_name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-widest font-extrabold text-[#785a4b]">
                Client Workspace
              </p>
              <h1 className="text-lg sm:text-2xl font-black tracking-tight text-[#2d1f18] truncate">
                {tenderData.business_name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            <a
              href={`/t/${tenderData.slug}`}
              target="_blank"
              rel="noreferrer"
              className={`px-4 py-2.5 rounded-2xl text-xs flex items-center gap-1.5 ${glassPillBtn}`}
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#6b4c3a]" /> Web Pelanggan
            </a>
            <button
              onClick={handleLogout}
              title="Keluar"
              className="p-2.5 rounded-2xl bg-white/50 hover:bg-rose-500/20 border border-white/75 backdrop-blur-xl text-[#4a3126] hover:text-rose-700 transition-all duration-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Peringatan Masa Aktif Hampir Habis */}
        {daysLeft <= 5 && (
          <div className="smooth-in p-4 rounded-3xl bg-amber-100/75 border border-amber-300/80 backdrop-blur-2xl shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0" />
              <p className="text-xs font-semibold text-[#3a2820]">
                {daysLeft > 0
                  ? `Masa aktif langganan stand Anda tersisa ${daysLeft} hari lagi.`
                  : 'Masa aktif langganan telah habis. Perpanjang sekarang agar QR tetap aktif.'}
              </p>
            </div>
            <button
              onClick={() => setActiveTab('billing')}
              className={`px-4 py-2 rounded-2xl text-xs shrink-0 ${glassPillBtn}`}
            >
              Perpanjang Sekarang
            </button>
          </div>
        )}

        {/* Glass Dock Navigation */}
        <nav className="smooth-in flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar" style={{ animationDelay: '0.06s' }}>
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <div key={item.id} className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold whitespace-nowrap border backdrop-blur-2xl transition-all duration-300 ${
                    isActive
                      ? 'bg-[#3a2820] text-[#fff8f0] border-[#3a2820] shadow-[0_10px_25px_rgba(45,31,24,0.28)] scale-[1.02]'
                      : 'bg-white/45 hover:bg-white/70 text-[#3a2820] border-white/65'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        isActive ? 'bg-white/20 text-white' : 'bg-[#6b4c3a]/15 text-[#3a2820]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
                {idx < navItems.length - 1 && <Divider />}
              </div>
            );
          })}
        </nav>

        {/* 4 Spatial Metric Cards */}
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
              className={`smooth-in cursor-pointer p-4 sm:p-5 rounded-3xl ${spatialGlass} hover:bg-white/65 hover:-translate-y-0.5 active:scale-[0.98]`}
              style={{ animationDelay: `${0.1 + i * 0.05}s` }}
            >
              <p className="text-xl sm:text-2xl font-black tracking-tight text-[#2d1f18]">{stat.value}</p>
              <p className="text-[11px] text-[#4a3126] font-bold mt-1">{stat.label}</p>
              <p className="text-[10px] text-[#785a4b] font-semibold mt-0.5">{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* TAB 1: QR CODE STAND */}
        {activeTab === 'qr' && (
          <div className={`max-w-md mx-auto rounded-[2.2rem] p-7 text-center space-y-5 smooth-in ${spatialGlass}`}>
            <div>
              <h2 className="text-lg font-black text-[#2d1f18]">QR Code {tenderData.business_name}</h2>
              <p className="text-xs text-[#6b4c3a] mt-1">
                Cetak atau tempel QR ini di meja kasir agar pelanggan dapat memberi rating & foto
              </p>
            </div>

            <div ref={qrRef} className="bg-white/95 p-5 rounded-3xl inline-block shadow-xl border border-white">
              {publicUrl && <QRCodeCanvas value={publicUrl} size={215} level="H" includeMargin={true} />}
            </div>

            <div className="p-3 bg-white/55 border border-white/75 backdrop-blur-xl rounded-2xl text-xs font-mono text-[#4a3126] break-all">
              {publicUrl}
            </div>

            <button
              onClick={downloadQR}
              className="w-full py-3.5 rounded-2xl text-xs font-extrabold bg-[#3a2820] hover:bg-[#2d1f18] text-[#fff8f0] flex items-center justify-center gap-2 shadow-xl transition-all duration-300 active:scale-95"
            >
              <Download className="w-4 h-4" /> Download QR Code (PNG)
            </button>
          </div>
        )}

        {/* TAB 2: MODERASI ULASAN & FOTO */}
        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 smooth-in">
            {reviews.length === 0 ? (
              <div className={`col-span-full p-10 rounded-3xl text-center text-xs font-semibold text-[#6b4c3a] ${spatialGlass}`}>
                Belum ada ulasan atau foto dari pelanggan.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`rounded-3xl p-5 flex flex-col justify-between gap-4 ${spatialGlass} ${
                    !rev.is_visible ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex gap-4">
                    {rev.photo_url && (
                      <img
                        src={rev.photo_url}
                        alt="Foto Pelanggan"
                        onClick={() => setPreviewPhoto(rev.photo_url)}
                        className="w-20 h-20 sm:w-24 sm:h-24 aspect-square object-cover rounded-2xl border border-white/80 cursor-zoom-in shrink-0 shadow-md hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#3a2820] bg-white/65 border border-white/80 px-2.5 py-0.5 rounded-full">
                          <Phone className="w-3 h-3" /> {rev.whatsapp_number}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                            rev.is_visible
                              ? 'bg-emerald-500/15 border-emerald-600/30 text-emerald-900'
                              : 'bg-amber-500/20 border-amber-600/30 text-amber-900'
                          }`}
                        >
                          {rev.is_visible ? 'Tampil' : 'Hidden'}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 text-amber-600 my-1.5">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-amber-500" />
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
                              className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${glassPillBtn}`}
                            >
                              <Check className="w-3 h-3 text-emerald-700" /> Simpan
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${glassPillBtn}`}
                            >
                              <X className="w-3 h-3" /> Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#2d1f18] font-medium break-words leading-relaxed">{rev.comment}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#785a4b]/15 flex items-center justify-between text-xs">
                    <span className="text-[11px] font-semibold text-[#785a4b]">
                      {new Date(rev.created_at).toLocaleDateString('id-ID')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleVisibility(rev.id, rev.is_visible)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 ${glassPillBtn}`}
                      >
                        {rev.is_visible ? <><EyeOff className="w-3 h-3" /> Hide</> : <><Eye className="w-3 h-3" /> Show</>}
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(rev.id);
                          setEditComment(rev.comment);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 ${glassPillBtn}`}
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        onClick={() => deleteReview(rev.id)}
                        className="px-3 py-1.5 rounded-xl bg-white/55 hover:bg-rose-500/20 border border-white/75 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition-all duration-300"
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

        {/* TAB 3: EDIT TAMPILAN & LOGO */}
        {activeTab === 'theme' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 smooth-in">
            <div className={`rounded-[2rem] p-6 space-y-4 ${spatialGlass}`}>
              <h2 className="font-black text-base text-[#2d1f18]">Edit Tampilan & Bingkai Kamera</h2>

              <div>
                <label className="block text-[11px] font-extrabold text-[#4a3126] mb-1.5">
                  Logo Stand / Usaha (Otomatis Proporsional di Semua HP)
                </label>
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 aspect-square shrink-0 rounded-2xl bg-white/80 border border-white p-1.5 flex items-center justify-center shadow-sm overflow-hidden">
                    {theme.logo_url ? (
                      <img src={theme.logo_url} alt="Logo" className="w-full h-full object-contain rounded-xl" />
                    ) : (
                      <span className="text-xs font-bold text-[#785a4b]">Logo</span>
                    )}
                  </div>
                  <label className={`px-4 py-2.5 rounded-2xl text-xs cursor-pointer flex items-center gap-2 ${glassPillBtn}`}>
                    <Upload className="w-4 h-4 text-[#6b4c3a]" />
                    {uploadingAsset ? 'Mengunggah...' : 'Upload Logo'}
                    <input type="file" accept="image/*" onChange={(e) => handleUploadFile(e, 'logo')} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-[#4a3126] mb-1">Judul Halaman Pelanggan</label>
                <input
                  type="text"
                  value={theme.header_title}
                  onChange={(e) => setTheme({ ...theme, header_title: e.target.value })}
                  className={glassInput}
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-[#4a3126] mb-1">Sub-judul Sambutan</label>
                <textarea
                  rows={2}
                  value={theme.header_subtitle}
                  onChange={(e) => setTheme({ ...theme, header_subtitle: e.target.value })}
                  className={glassInput}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-[#4a3126] mb-1">Warna Tombol</label>
                  <div className="flex items-center gap-2 bg-white/55 border border-white/75 backdrop-blur-xl p-2 rounded-2xl">
                    <input
                      type="color"
                      value={theme.primary_color}
                      onChange={(e) => setTheme({ ...theme, primary_color: e.target.value })}
                      className="w-8 h-8 rounded-xl cursor-pointer bg-transparent border-0"
                    />
                    <span className="text-xs font-mono font-bold text-[#3a2820]">{theme.primary_color}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#4a3126] mb-1">Warna Latar</label>
                  <div className="flex items-center gap-2 bg-white/55 border border-white/75 backdrop-blur-xl p-2 rounded-2xl">
                    <input
                      type="color"
                      value={theme.bg_color}
                      onChange={(e) => setTheme({ ...theme, bg_color: e.target.value })}
                      className="w-8 h-8 rounded-xl cursor-pointer bg-transparent border-0"
                    />
                    <span className="text-xs font-mono font-bold text-[#3a2820]">{theme.bg_color}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#785a4b]/15">
                <label className="block text-[11px] font-black text-[#4a3126] uppercase tracking-wider">
                  Bingkai Foto Kamera
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PRESET_FRAMES.map((pf) => (
                    <button
                      key={pf.id}
                      type="button"
                      onClick={() => setTheme({ ...theme, active_frame_url: pf.url })}
                      className={`p-3 rounded-2xl text-xs text-left border backdrop-blur-xl transition-all duration-300 ${
                        theme.active_frame_url === pf.url
                          ? 'bg-[#3a2820] text-[#fff8f0] border-[#3a2820] font-bold shadow-md'
                          : 'bg-white/50 border-white/70 text-[#3a2820] hover:bg-white/75'
                      }`}
                    >
                      {pf.name}
                    </button>
                  ))}
                </div>
                <label className={`flex items-center justify-center gap-2 px-4 py-3 rounded-2xl cursor-pointer text-xs ${glassPillBtn}`}>
                  <ImageIcon className="w-4 h-4 text-[#6b4c3a]" />
                  Upload Bingkai Custom (PNG Transparan)
                  <input type="file" accept="image/png" onChange={(e) => handleUploadFile(e, 'frame')} className="hidden" />
                </label>
              </div>

              <button
                onClick={saveThemeConfig}
                disabled={savingTheme}
                className="w-full py-3.5 rounded-2xl text-xs font-extrabold bg-[#3a2820] hover:bg-[#2d1f18] text-[#fff8f0] shadow-xl transition-all duration-300 active:scale-95"
              >
                {savingTheme ? 'Menyimpan...' : 'Simpan & Terapkan ke Web Pelanggan'}
              </button>
            </div>

            {/* Live Preview */}
            <div className={`rounded-[2rem] p-6 ${spatialGlass}`}>
              <p className="text-[11px] font-extrabold text-[#6b4c3a] uppercase tracking-wider mb-3">
                Live Preview Pelanggan (Mobile)
              </p>
              <div
                style={{ backgroundColor: theme.bg_color }}
                className="max-w-[340px] mx-auto rounded-[2rem] p-5 border border-white/75 min-h-[440px] flex flex-col items-center text-center shadow-inner"
              >
                {theme.logo_url && (
                  <div className="w-16 h-16 aspect-square rounded-2xl bg-white/85 p-1.5 shadow-md mb-3 flex items-center justify-center overflow-hidden">
                    <img src={theme.logo_url} alt="Logo" className="w-full h-full object-contain rounded-xl" />
                  </div>
                )}
                <h3 className="text-base font-black text-[#2d1f18]">{theme.header_title}</h3>
                <p className="text-xs text-[#4a3126] mt-1">{theme.header_subtitle}</p>
                <div className="w-full mt-5 p-4 rounded-2xl bg-white/55 backdrop-blur-xl border border-white/75 text-left space-y-3">
                  <div className="h-28 rounded-xl bg-white/60 border border-white/80 flex items-center justify-center text-xs font-semibold text-[#6b4c3a]">
                    Kamera + Bingkai Aktif
                  </div>
                  <div className="h-9 rounded-xl bg-white/60 border border-white/80 px-3 flex items-center text-xs text-[#785a4b]">
                    Nomor WhatsApp
                  </div>
                  <button
                    type="button"
                    style={{ backgroundColor: theme.primary_color }}
                    className="w-full py-2.5 rounded-xl text-xs font-extrabold text-white shadow-md"
                  >
                    Kirim Ulasan
                  </button>
                </div>
                <div className="mt-auto pt-5 text-[11px] font-semibold text-[#4a3126]/70">layout by reyyztore</div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LANGGANAN BULANAN & UPLOAD BUKTI QRIS */}
        {activeTab === 'billing' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 smooth-in">
            <div className={`rounded-[2rem] p-6 space-y-4 ${spatialGlass}`}>
              <div className="flex items-center justify-between">
                <h2 className="font-black text-base text-[#2d1f18]">Perpanjang Langganan Bulanan</h2>
                <span className="px-3 py-1 rounded-full bg-white/65 border border-white text-[11px] font-extrabold text-[#3a2820]">
                  Sisa: {daysLeft > 0 ? `${daysLeft} Hari` : '0 Hari'}
                </span>
              </div>

              <p className="text-xs text-[#4a3126]">
                Scan QRIS di bawah ini sesuai pilihan durasi langganan, lalu unggah foto bukti transfer untuk di-ACC admin.
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                {[1, 3, 6].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMonthsToBuy(m)}
                    className={`p-3 rounded-2xl border backdrop-blur-xl text-center transition-all duration-300 ${
                      monthsToBuy === m
                        ? 'bg-[#3a2820] text-[#fff8f0] border-[#3a2820] shadow-lg scale-[1.02]'
                        : 'bg-white/55 border-white/75 text-[#2d1f18] hover:bg-white/80'
                    }`}
                  >
                    <p className="text-xs font-extrabold">{m} Bulan</p>
                    <p className={`text-[10px] mt-0.5 font-semibold ${monthsToBuy === m ? 'text-amber-200' : 'text-[#6b4c3a]'}`}>
                      Rp {(Number(globalSettings.monthly_price || 25000) * m).toLocaleString('id-ID')}
                    </p>
                  </button>
                ))}
              </div>

              {globalSettings.subscription_qris_url ? (
                <div className="bg-white/95 p-4 rounded-3xl w-52 sm:w-56 mx-auto shadow-xl border border-white text-center">
                  <img
                    src={globalSettings.subscription_qris_url}
                    alt="QRIS Pembayaran Reyyztore"
                    className="w-full h-auto object-contain rounded-2xl"
                  />
                  <p className="text-[11px] font-black text-[#2d1f18] mt-2">
                    Total: Rp {(Number(globalSettings.monthly_price || 25000) * monthsToBuy).toLocaleString('id-ID')}
                  </p>
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-white/55 border border-white/75 text-center text-xs font-semibold text-[#6b4c3a]">
                  QRIS pembayaran belum diatur oleh Admin. Silakan hubungi Admin Reyyztore.
                </div>
              )}

              <label className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl cursor-pointer text-xs font-extrabold bg-[#3a2820] hover:bg-[#2d1f18] text-[#fff8f0] shadow-xl transition-all duration-300 active:scale-95">
                <Upload className="w-4 h-4" />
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

            {/* Riwayat Status Approval */}
            <div className={`rounded-[2rem] p-6 space-y-4 ${spatialGlass}`}>
              <h2 className="font-black text-base text-[#2d1f18]">Riwayat Pembayaran & Status ACC</h2>
              {payments.length === 0 ? (
                <p className="text-xs font-semibold text-[#6b4c3a] py-8 text-center">
                  Belum ada riwayat transaksi perpanjangan langganan.
                </p>
              ) : (
                <div className="space-y-3">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-2xl bg-white/55 border border-white/75 backdrop-blur-xl flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={p.proof_url}
                          alt="Bukti"
                          onClick={() => setPreviewPhoto(p.proof_url)}
                          className="w-12 h-12 aspect-square rounded-xl object-cover border border-white cursor-zoom-in"
                        />
                        <div>
                          <p className="text-xs font-extrabold text-[#2d1f18]">
                            Rp {Number(p.amount).toLocaleString('id-ID')} ({p.months || 1} Bulan)
                          </p>
                          <p className="text-[10px] font-semibold text-[#785a4b] mt-0.5">
                            {new Date(p.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 border shrink-0 ${
                          p.status === 'approved'
                            ? 'bg-emerald-500/15 border-emerald-600/30 text-emerald-900'
                            : p.status === 'rejected'
                            ? 'bg-rose-500/15 border-rose-600/30 text-rose-900'
                            : 'bg-amber-500/20 border-amber-600/30 text-amber-900'
                        }`}
                      >
                        {p.status === 'approved' ? (
                          <><CheckCircle2 className="w-3 h-3" /> ACC Aktif</>
                        ) : p.status === 'rejected' ? (
                          <><XCircle className="w-3 h-3" /> Ditolak</>
                        ) : (
                          <><Clock className="w-3 h-3" /> Menunggu ACC</>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <footer className="text-center text-[11px] font-bold text-[#4a3126]/70 pt-4">
          layout by reyyztore
        </footer>
      </div>

      {/* Lightbox Preview Foto */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-[#1c1310]/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <img
            src={previewPhoto}
            alt="Preview"
            className="max-w-full max-h-[85vh] rounded-3xl border-2 border-white/80 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

function Divider() {
  return <div className="w-5 h-px shrink-0" style={{ background: 'rgba(120,90,75,.25)' }} />;
}

function Room() {
  if (BG_IMAGE) {
    return <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${BG_IMAGE})` }} />;
  }
  return (
    <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#d6c7bd 0%,#cdbbaf 55%,#bfa99b 100%)' }}>
      <div className="absolute inset-y-0 left-[4%] w-px bg-white/25" />
      <div className="absolute inset-y-0 left-[42%] w-px bg-black/5" />
      <div className="absolute left-0 top-[14%] w-[5%] h-[52%]" style={{ background: 'linear-gradient(90deg,#4b362b,#2d1f18)' }} />
      <div
        className="absolute right-[3%] top-[16%] w-[26%] h-[46%] max-md:hidden"
        style={{ background: 'linear-gradient(180deg,#2d2019,#1c1310)', boxShadow: 'inset 0 0 0 5px #5a4234' }}
      >
        {[34, 68].map((t) => (
          <i key={t} className="absolute inset-x-0 h-[7px]" style={{ top: `${t}%`, background: '#6d5140' }} />
        ))}
        <i className="absolute right-[14%] top-[42%] w-[16%] h-[26%] rounded-md bg-[#0f0b09]" />
      </div>
      <div
        className="absolute inset-x-0 bottom-0 h-[26%]"
        style={{
          background: 'linear-gradient(180deg,#6b4c3a 0%,#4a3126 40%,#caa98c 41%,#d9c4b0 100%)',
          boxShadow: '0 -4px 40px rgba(255,205,140,.55)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-[25.6%] h-[3px]"
        style={{ background: '#ffd9a0', boxShadow: '0 0 24px 6px rgba(255,200,130,.75)' }}
      />
      <div className="absolute left-[18%] bottom-[26%] w-[16%] h-[5%] rounded-sm bg-[#16100d] max-md:hidden" />
      <svg className="absolute right-[18%] bottom-[26%] w-[110px] h-[190px] max-md:hidden" viewBox="0 0 110 190" fill="none">
        <path
          d="M55 150 C52 110 50 80 56 28 M55 140 C70 120 82 100 92 70 M54 128 C38 108 26 90 18 60 M56 90 C70 76 80 60 84 40 M52 100 C40 84 34 70 32 48"
          stroke="#4a3a2a"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {[
          [56, 28],
          [92, 70],
          [18, 60],
          [84, 40],
          [32, 48],
          [74, 92],
          [40, 84],
          [64, 56],
          [30, 74],
          [86, 58],
        ].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="5" ry="3" fill="#5a4a38" transform={`rotate(${i * 37} ${x} ${y})`} />
        ))}
        <path d="M30 150 Q55 142 80 150 L74 188 Q55 192 36 188 Z" fill="#a58e7e" />
      </svg>
    </div>
  );
}
