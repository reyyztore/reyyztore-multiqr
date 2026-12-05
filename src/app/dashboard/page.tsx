'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { QRCodeCanvas } from 'qrcode.react';
import {
  QrCode, MessageSquare, Palette, CreditCard, Download, Eye, EyeOff,
  Edit3, Trash2, LogOut, ExternalLink, Upload, Check, X, Phone, Star,
  Image as ImageIcon, Clock, CheckCircle2, XCircle, ShieldAlert, Sparkles
} from 'lucide-react';

const PRESET_FRAMES = [
  { id: 'none', name: 'Tanpa Bingkai', url: '' },
  { id: 'gold-luxe', name: 'Gold Modern Border', url: 'preset:gold' },
  { id: 'neon-cyber', name: 'Neon Cyber Gradient', url: 'preset:neon' },
  { id: 'polaroid-clean', name: 'Classic Polaroid White', url: 'preset:polaroid' },
];

const DASHBOARD_THEMES: Record<string, {
  name: string;
  swatch: string;
  isDark: boolean;
  bgStyle: string;
  orbs: string[];
}> = {
  'azure-liquid': {
    name: 'Azure Ocean Blue (Default)',
    swatch: 'linear-gradient(135deg, #0ea5e9, #1d4ed8)',
    isDark: true,
    bgStyle: 'radial-gradient(circle at 12% 15%, #0284c7 0%, #0f172a 48%, #020617 100%)',
    orbs: ['bg-sky-400/35', 'bg-blue-600/35', 'bg-cyan-300/25'],
  },
  'arctic-crystal': {
    name: 'Arctic Sky Crystal',
    swatch: 'linear-gradient(135deg, #bae6fd, #3b82f6)',
    isDark: false,
    bgStyle: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 45%, #dbeafe 100%)',
    orbs: ['bg-sky-400/40', 'bg-blue-500/30', 'bg-indigo-300/35'],
  },
  'midnight-cobalt': {
    name: 'Midnight Cobalt Deep',
    swatch: 'linear-gradient(135deg, #1e3a8a, #090d16)',
    isDark: true,
    bgStyle: 'radial-gradient(circle at 80% 10%, #1d4ed8 0%, #090d16 55%, #030712 100%)',
    orbs: ['bg-blue-500/30', 'bg-indigo-500/30', 'bg-sky-400/20'],
  },
  'warm-studio': {
    name: 'Warm Studio Sand',
    swatch: 'linear-gradient(135deg, #d6c7bd, #6b4c3a)',
    isDark: false,
    bgStyle: 'linear-gradient(180deg, #d6c7bd 0%, #cdbbaf 55%, #bfa99b 100%)',
    orbs: ['bg-amber-200/45', 'bg-orange-300/30', 'bg-stone-400/30'],
  },
};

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
    primary_color: '#0284c7',
    bg_color: '#e0f2fe',
    card_style: 'glass',
    active_frame_url: '',
    require_photo: false,
    dashboard_theme: 'azure-liquid',
    dashboard_bg_url: '',
    customer_theme: 'azure-liquid',
    customer_bg_url: '',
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

  const handleUploadFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'frame' | 'dashboard_bg' | 'customer_bg'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    setUploadingAsset(true);
    const bucket = target === 'frame' ? 'frames' : 'assets';
    const fileName = `${session.slug}-${target}-${Date.now()}.${file.name.split('.').pop()}`;
    const { error } = await supabase.storage.from(bucket).upload(fileName, file, { upsert: true });
    if (!error) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);
      if (target === 'logo') {
        setTheme({ ...theme, logo_url: data.publicUrl });
      } else if (target === 'frame') {
        setTheme({ ...theme, active_frame_url: data.publicUrl });
      } else if (target === 'dashboard_bg') {
        setTheme({ ...theme, dashboard_bg_url: data.publicUrl });
      } else {
        setTheme({ ...theme, customer_bg_url: data.publicUrl });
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
    if (!error) alert('Tema Dashboard & Tampilan Pelanggan berhasil disimpan!');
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

  const activePreset = DASHBOARD_THEMES[theme.dashboard_theme] || DASHBOARD_THEMES['azure-liquid'];
  const isDark = activePreset.isDark;

  if (!tenderData) {
    return (
      <div className="min-h-screen relative flex items-center justify-center text-white text-sm font-semibold">
        <LiquidBackdrop preset={activePreset} customBgUrl={theme.dashboard_bg_url} />
        <div className="relative z-10 px-6 py-4 rounded-3xl liquid-glass-dark">
          Memuat Liquid Workspace...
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
    { id: 'theme', label: 'Tampilan & Tema', icon: Palette },
    { id: 'billing', label: 'Langganan', icon: CreditCard, badge: daysLeft <= 5 ? '!' : undefined },
  ];

  const glassCard = isDark ? 'liquid-glass-dark text-white' : 'liquid-glass-light text-slate-900';
  const glassInner = isDark
    ? 'bg-white/[0.07] hover:bg-white/[0.12] border border-white/20 backdrop-blur-2xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] transition-all duration-300'
    : 'bg-white/55 hover:bg-white/75 border border-white/80 backdrop-blur-2xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)] transition-all duration-300';
  const glassBtn = isDark
    ? 'bg-white/[0.12] hover:bg-white/[0.22] active:scale-[0.97] border border-white/30 backdrop-blur-2xl text-white font-bold shadow-[0_6px_20px_rgba(0,0,0,0.22),inset_0_1px_1px_rgba(255,255,255,0.45)] transition-all duration-300'
    : 'bg-white/65 hover:bg-white/90 active:scale-[0.97] border border-white/90 backdrop-blur-2xl text-slate-900 font-bold shadow-[0_6px_20px_rgba(14,116,144,0.12),inset_0_1px_1px_rgba(255,255,255,1)] transition-all duration-300';
  const primaryActionBtn =
    'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-extrabold border border-white/40 shadow-[0_10px_28px_rgba(14,165,233,0.4),inset_0_1px_1px_rgba(255,255,255,0.6)] transition-all duration-300 active:scale-95';
  const glassInput = isDark
    ? 'w-full px-4 py-3 bg-white/[0.08] focus:bg-white/[0.14] border border-white/25 backdrop-blur-2xl rounded-2xl text-xs text-white placeholder:text-sky-200/50 focus:outline-none focus:ring-2 focus:ring-sky-400/50 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] transition-all duration-300'
    : 'w-full px-4 py-3 bg-white/60 focus:bg-white/85 border border-white/85 backdrop-blur-2xl rounded-2xl text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)] transition-all duration-300';
  const mutedText = isDark ? 'text-sky-100/75' : 'text-slate-600';

  const previewCustomerPreset =
    DASHBOARD_THEMES[theme.customer_theme || 'azure-liquid'] || DASHBOARD_THEMES['azure-liquid'];

  return (
    <div className="min-h-screen relative overflow-x-hidden pb-24 selection:bg-sky-500 selection:text-white">
      <LiquidGlobalStyles />

      {/* HD Liquid Glass Dynamic Backdrop */}
      <LiquidBackdrop preset={activePreset} customBgUrl={theme.dashboard_bg_url} />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 relative z-10 space-y-5">
        {/* Top Liquid Header */}
        <header className={`smooth-in flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-[2rem] ${glassCard}`}>
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 aspect-square shrink-0 rounded-2xl bg-white/90 border border-white shadow-lg p-1.5 flex items-center justify-center overflow-hidden">
              {theme.logo_url ? (
                <img
                  src={theme.logo_url}
                  alt={tenderData.business_name}
                  className="w-full h-full object-contain rounded-xl"
                />
              ) : (
                <span className="text-lg sm:text-xl font-black text-sky-700">
                  {tenderData.business_name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-[11px] uppercase tracking-widest font-extrabold ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
                Agentic Liquid Workspace
              </p>
              <h1 className="text-lg sm:text-2xl font-black tracking-tight truncate">
                {tenderData.business_name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            <a
              href={`/t/${tenderData.slug}`}
              target="_blank"
              rel="noreferrer"
              className={`px-4 py-2.5 rounded-2xl text-xs flex items-center gap-1.5 ${glassBtn}`}
            >
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" /> Web Pelanggan
            </a>
            <button
              onClick={handleLogout}
              title="Keluar"
              className={`p-2.5 rounded-2xl ${glassBtn} hover:!border-rose-400/60 hover:text-rose-400`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Peringatan Masa Aktif Hampir Habis */}
        {daysLeft <= 5 && (
          <div className={`smooth-in p-4 rounded-3xl border backdrop-blur-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark ? 'bg-amber-500/20 border-amber-300/40 text-amber-100' : 'bg-amber-100/80 border-amber-400/70 text-amber-950'
          }`}>
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
              <p className="text-xs font-semibold">
                {daysLeft > 0
                  ? `Masa aktif langganan stand Anda tersisa ${daysLeft} hari lagi.`
                  : 'Masa aktif langganan telah habis. Perpanjang sekarang agar QR tetap aktif.'}
              </p>
            </div>
            <button
              onClick={() => setActiveTab('billing')}
              className={`px-4 py-2 rounded-2xl text-xs shrink-0 ${primaryActionBtn}`}
            >
              Perpanjang Sekarang
            </button>
          </div>
        )}

        {/* Liquid Dock Navigation */}
        <nav className="smooth-in flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar" style={{ animationDelay: '0.06s' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold whitespace-nowrap border backdrop-blur-3xl transition-all duration-300 shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-white/50 shadow-[0_10px_28px_rgba(14,165,233,0.45),inset_0_1px_1px_rgba(255,255,255,0.65)] scale-[1.02]'
                    : isDark
                    ? 'bg-white/[0.08] hover:bg-white/[0.16] text-white/90 border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]'
                    : 'bg-white/55 hover:bg-white/85 text-slate-800 border-white/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isActive ? 'bg-white/25 text-white' : 'bg-sky-500/20 text-sky-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 4 Spatial Liquid Metric Cards */}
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
              className={`smooth-in cursor-pointer p-4 sm:p-5 rounded-3xl ${glassCard} hover:-translate-y-0.5 active:scale-[0.98]`}
              style={{ animationDelay: `${0.1 + i * 0.05}s` }}
            >
              <p className="text-xl sm:text-2xl font-black tracking-tight">{stat.value}</p>
              <p className="text-[11px] font-bold mt-1">{stat.label}</p>
              <p className={`text-[10px] font-semibold mt-0.5 ${mutedText}`}>{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* TAB 1: QR CODE STAND */}
        {activeTab === 'qr' && (
          <div className={`max-w-md mx-auto rounded-[2.2rem] p-7 text-center space-y-5 smooth-in ${glassCard}`}>
            <div>
              <h2 className="text-lg font-black">QR Code {tenderData.business_name}</h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Cetak atau tempel QR ini di meja kasir agar pelanggan dapat memberi rating & foto
              </p>
            </div>

            <div ref={qrRef} className="bg-white p-5 rounded-3xl inline-block shadow-2xl border-2 border-white">
              {publicUrl && <QRCodeCanvas value={publicUrl} size={215} level="H" includeMargin={true} />}
            </div>

            <div className={`p-3 rounded-2xl text-xs font-mono break-all ${glassInner}`}>
              {publicUrl}
            </div>

            <button
              onClick={downloadQR}
              className={`w-full py-3.5 rounded-2xl text-xs flex items-center justify-center gap-2 ${primaryActionBtn}`}
            >
              <Download className="w-4 h-4" /> Download QR Code (PNG)
            </button>
          </div>
        )}

        {/* TAB 2: MODERASI ULASAN & FOTO */}
        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 smooth-in">
            {reviews.length === 0 ? (
              <div className={`col-span-full p-10 rounded-3xl text-center text-xs font-semibold ${glassCard} ${mutedText}`}>
                Belum ada ulasan atau foto dari pelanggan.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`rounded-3xl p-5 flex flex-col justify-between gap-4 ${glassCard} ${
                    !rev.is_visible ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex gap-4">
                    {rev.photo_url && (
                      <img
                        src={rev.photo_url}
                        alt="Foto Pelanggan"
                        onClick={() => setPreviewPhoto(rev.photo_url)}
                        className="w-20 h-20 sm:w-24 sm:h-24 aspect-square object-cover rounded-2xl border border-white/60 cursor-zoom-in shrink-0 shadow-lg hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full ${glassInner}`}>
                          <Phone className="w-3 h-3 text-sky-400" /> {rev.whatsapp_number}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                            rev.is_visible
                              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                              : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                          }`}
                        >
                          {rev.is_visible ? 'Tampil' : 'Hidden'}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 text-amber-400 my-1.5">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-amber-400" />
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
                              className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${glassBtn}`}
                            >
                              <Check className="w-3 h-3 text-emerald-400" /> Simpan
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${glassBtn}`}
                            >
                              <X className="w-3 h-3" /> Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs font-medium break-words leading-relaxed">{rev.comment}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/15 flex items-center justify-between text-xs">
                    <span className={`text-[11px] font-semibold ${mutedText}`}>
                      {new Date(rev.created_at).toLocaleDateString('id-ID')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleVisibility(rev.id, rev.is_visible)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 ${glassBtn}`}
                      >
                        {rev.is_visible ? <><EyeOff className="w-3 h-3" /> Hide</> : <><Eye className="w-3 h-3" /> Show</>}
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(rev.id);
                          setEditComment(rev.comment);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 ${glassBtn}`}
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        onClick={() => deleteReview(rev.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 text-rose-400 ${glassBtn}`}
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

        {/* TAB 3: EDIT TEMA DASHBOARD & TAMPILAN PELANGGAN */}
        {activeTab === 'theme' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 smooth-in">
            <div className="space-y-6">
              {/* KARTU 1: PENGATURAN BACKGROUND & TEMA DASHBOARD */}
              <div className={`rounded-[2rem] p-6 space-y-4 ${glassCard}`}>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-sky-400" />
                  <h2 className="font-black text-base">Tema & Background Dashboard</h2>
                </div>
                <p className={`text-xs ${mutedText}`}>
                  Pilih nuansa Liquid Glass untuk ruang kerja dashboard Anda atau unggah wallpaper HD sendiri.
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  {Object.entries(DASHBOARD_THEMES).map(([key, item]) => {
                    const selected = theme.dashboard_theme === key && !theme.dashboard_bg_url;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTheme({ ...theme, dashboard_theme: key, dashboard_bg_url: '' })}
                        className={`p-3 rounded-2xl text-left border backdrop-blur-2xl flex items-center gap-2.5 transition-all duration-300 ${
                          selected
                            ? 'border-sky-400 bg-sky-500/25 shadow-[0_0_20px_rgba(14,165,233,0.3)] scale-[1.01]'
                            : glassInner
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full shrink-0 border border-white/70 shadow-sm"
                          style={{ background: item.swatch }}
                        />
                        <span className="text-[11px] font-extrabold leading-tight">{item.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl cursor-pointer text-xs ${glassBtn}`}>
                    <Upload className="w-4 h-4 text-sky-400" />
                    {uploadingAsset ? 'Mengunggah...' : 'Upload Wallpaper HD Dashboard'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadFile(e, 'dashboard_bg')}
                      className="hidden"
                    />
                  </label>
                  {theme.dashboard_bg_url && (
                    <button
                      type="button"
                      onClick={() => setTheme({ ...theme, dashboard_bg_url: '' })}
                      className={`px-3.5 py-3 rounded-2xl text-xs text-rose-400 ${glassBtn}`}
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* KARTU 2: EDIT TAMPILAN & BACKGROUND HALAMAN PELANGGAN */}
              <div className={`rounded-[2rem] p-6 space-y-4 ${glassCard}`}>
                <h2 className="font-black text-base">Tampilan, Background & Bingkai Pelanggan</h2>

                <div>
                  <label className={`block text-[11px] font-extrabold mb-1.5 ${mutedText}`}>
                    Logo Stand / Usaha (Proporsional di Semua HP)
                  </label>
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 aspect-square shrink-0 rounded-2xl bg-white border border-white p-1.5 flex items-center justify-center shadow-md overflow-hidden">
                      {theme.logo_url ? (
                        <img src={theme.logo_url} alt="Logo" className="w-full h-full object-contain rounded-xl" />
                      ) : (
                        <span className="text-xs font-bold text-slate-500">Logo</span>
                      )}
                    </div>
                    <label className={`px-4 py-2.5 rounded-2xl text-xs cursor-pointer flex items-center gap-2 ${glassBtn}`}>
                      <Upload className="w-4 h-4 text-sky-400" />
                      {uploadingAsset ? 'Mengunggah...' : 'Upload Logo'}
                      <input type="file" accept="image/*" onChange={(e) => handleUploadFile(e, 'logo')} className="hidden" />
                    </label>
                  </div>
                </div>

                <div>
                  <label className={`block text-[11px] font-extrabold mb-1 ${mutedText}`}>Judul Halaman Pelanggan</label>
                  <input
                    type="text"
                    value={theme.header_title}
                    onChange={(e) => setTheme({ ...theme, header_title: e.target.value })}
                    className={glassInput}
                  />
                </div>

                <div>
                  <label className={`block text-[11px] font-extrabold mb-1 ${mutedText}`}>Sub-judul Sambutan</label>
                  <textarea
                    rows={2}
                    value={theme.header_subtitle}
                    onChange={(e) => setTheme({ ...theme, header_subtitle: e.target.value })}
                    className={glassInput}
                  />
                </div>

                <div>
                  <label className={`block text-[11px] font-extrabold mb-1 ${mutedText}`}>Warna Tombol Utama Pelanggan</label>
                  <div className={`flex items-center gap-2 p-2 rounded-2xl ${glassInner}`}>
                    <input
                      type="color"
                      value={theme.primary_color}
                      onChange={(e) => setTheme({ ...theme, primary_color: e.target.value })}
                      className="w-8 h-8 rounded-xl cursor-pointer bg-transparent border-0"
                    />
                    <span className="text-xs font-mono font-bold">{theme.primary_color}</span>
                  </div>
                </div>

                {/* Pengaturan Background Khusus Halaman Pelanggan */}
                <div className="space-y-2.5 pt-2 border-t border-white/15">
                  <label className={`block text-[11px] font-black uppercase tracking-wider ${mutedText}`}>
                    Background & Tema Default Halaman Pelanggan
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(DASHBOARD_THEMES).map(([key, item]) => {
                      const selected = (theme.customer_theme || 'azure-liquid') === key && !theme.customer_bg_url;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTheme({ ...theme, customer_theme: key, customer_bg_url: '' })}
                          className={`p-2.5 rounded-2xl text-left border backdrop-blur-2xl flex items-center gap-2 transition-all ${
                            selected
                              ? 'border-sky-400 bg-sky-500/25 font-bold shadow-md'
                              : glassInner
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full shrink-0 border border-white/70"
                            style={{ background: item.swatch }}
                          />
                          <span className="text-[11px] font-extrabold leading-tight">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl cursor-pointer text-xs ${glassBtn}`}>
                      <Upload className="w-4 h-4 text-sky-400" />
                      {uploadingAsset ? 'Mengunggah...' : 'Upload Foto Background Pelanggan'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadFile(e, 'customer_bg')}
                        className="hidden"
                      />
                    </label>
                    {theme.customer_bg_url && (
                      <button
                        type="button"
                        onClick={() => setTheme({ ...theme, customer_bg_url: '' })}
                        className={`px-3.5 py-3 rounded-2xl text-xs text-rose-400 ${glassBtn}`}
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-white/15">
                  <label className={`block text-[11px] font-black uppercase tracking-wider ${mutedText}`}>
                    Bingkai Foto Kamera
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {PRESET_FRAMES.map((pf) => (
                      <button
                        key={pf.id}
                        type="button"
                        onClick={() => setTheme({ ...theme, active_frame_url: pf.url })}
                        className={`p-3 rounded-2xl text-xs text-left border backdrop-blur-2xl transition-all duration-300 ${
                          theme.active_frame_url === pf.url
                            ? 'bg-sky-500/30 border-sky-400 font-bold shadow-md'
                            : glassInner
                        }`}
                      >
                        {pf.name}
                      </button>
                    ))}
                  </div>
                  <label className={`flex items-center justify-center gap-2 px-4 py-3 rounded-2xl cursor-pointer text-xs ${glassBtn}`}>
                    <ImageIcon className="w-4 h-4 text-sky-400" />
                    Upload Bingkai Custom (PNG Transparan)
                    <input type="file" accept="image/png" onChange={(e) => handleUploadFile(e, 'frame')} className="hidden" />
                  </label>
                </div>

                <button
                  onClick={saveThemeConfig}
                  disabled={savingTheme}
                  className={`w-full py-3.5 rounded-2xl text-xs ${primaryActionBtn}`}
                >
                  {savingTheme ? 'Menyimpan...' : 'Simpan Semua Perubahan Tema'}
                </button>
              </div>
            </div>

            {/* Live Preview Pelanggan */}
            <div className={`rounded-[2rem] p-6 h-fit ${glassCard}`}>
              <p className={`text-[11px] font-extrabold uppercase tracking-wider mb-3 ${mutedText}`}>
                Live Preview Pelanggan (Mobile)
              </p>
              <div
                style={
                  theme.customer_bg_url
                    ? { backgroundImage: `url(${theme.customer_bg_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : { background: previewCustomerPreset.bgStyle }
                }
                className={`max-w-[340px] mx-auto rounded-[2rem] p-5 border border-white/75 min-h-[450px] flex flex-col items-center text-center shadow-2xl ${
                  theme.customer_bg_url || previewCustomerPreset.isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {theme.logo_url && (
                  <div className="w-16 h-16 aspect-square rounded-2xl bg-white p-1.5 shadow-md mb-3 flex items-center justify-center overflow-hidden">
                    <img src={theme.logo_url} alt="Logo" className="w-full h-full object-contain rounded-xl" />
                  </div>
                )}
                <h3 className="text-base font-black">{theme.header_title}</h3>
                <p className="text-xs opacity-85 mt-1">{theme.header_subtitle}</p>
                <div className="w-full mt-5 p-4 rounded-2xl bg-white/15 backdrop-blur-2xl border border-white/35 text-left space-y-3 shadow-lg">
                  <div className="h-28 rounded-xl bg-white/15 border border-white/30 flex items-center justify-center text-xs font-semibold">
                    Kamera + Bingkai Aktif
                  </div>
                  <div className="h-9 rounded-xl bg-white/15 border border-white/30 px-3 flex items-center text-xs opacity-80">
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
                <div className="mt-auto pt-5 text-[11px] font-semibold opacity-80">layout by reyyztore</div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LANGGANAN BULANAN & UPLOAD BUKTI QRIS */}
        {activeTab === 'billing' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 smooth-in">
            <div className={`rounded-[2rem] p-6 space-y-4 ${glassCard}`}>
              <div className="flex items-center justify-between">
                <h2 className="font-black text-base">Perpanjang Langganan Bulanan</h2>
                <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${glassInner}`}>
                  Sisa: {daysLeft > 0 ? `${daysLeft} Hari` : '0 Hari'}
                </span>
              </div>

              <p className={`text-xs ${mutedText}`}>
                Scan QRIS di bawah ini sesuai pilihan durasi langganan, lalu unggah foto bukti transfer untuk di-ACC admin.
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                {[1, 3, 6].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMonthsToBuy(m)}
                    className={`p-3 rounded-2xl border backdrop-blur-2xl text-center transition-all duration-300 ${
                      monthsToBuy === m
                        ? 'bg-gradient-to-br from-sky-500 to-blue-600 text-white border-white/50 shadow-lg scale-[1.02]'
                        : glassInner
                    }`}
                  >
                    <p className="text-xs font-extrabold">{m} Bulan</p>
                    <p className={`text-[10px] mt-0.5 font-semibold ${monthsToBuy === m ? 'text-sky-100' : mutedText}`}>
                      Rp {(Number(globalSettings.monthly_price || 25000) * m).toLocaleString('id-ID')}
                    </p>
                  </button>
                ))}
              </div>

              {globalSettings.subscription_qris_url ? (
                <div className="bg-white p-4 rounded-3xl w-52 sm:w-56 mx-auto shadow-2xl border-2 border-white text-center text-slate-900">
                  <img
                    src={globalSettings.subscription_qris_url}
                    alt="QRIS Pembayaran Reyyztore"
                    className="w-full h-auto object-contain rounded-2xl"
                  />
                  <p className="text-[11px] font-black mt-2">
                    Total: Rp {(Number(globalSettings.monthly_price || 25000) * monthsToBuy).toLocaleString('id-ID')}
                  </p>
                </div>
              ) : (
                <div className={`p-6 rounded-2xl text-center text-xs font-semibold ${glassInner} ${mutedText}`}>
                  QRIS pembayaran belum diatur oleh Admin. Silakan hubungi Admin Reyyztore.
                </div>
              )}

              <label className={`flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl cursor-pointer text-xs ${primaryActionBtn}`}>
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
            <div className={`rounded-[2rem] p-6 space-y-4 ${glassCard}`}>
              <h2 className="font-black text-base">Riwayat Pembayaran & Status ACC</h2>
              {payments.length === 0 ? (
                <p className={`text-xs font-semibold py-8 text-center ${mutedText}`}>
                  Belum ada riwayat transaksi perpanjangan langganan.
                </p>
              ) : (
                <div className="space-y-3">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${glassInner}`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={p.proof_url}
                          alt="Bukti"
                          onClick={() => setPreviewPhoto(p.proof_url)}
                          className="w-12 h-12 aspect-square rounded-xl object-cover border border-white/70 cursor-zoom-in"
                        />
                        <div>
                          <p className="text-xs font-extrabold">
                            Rp {Number(p.amount).toLocaleString('id-ID')} ({p.months || 1} Bulan)
                          </p>
                          <p className={`text-[10px] font-semibold mt-0.5 ${mutedText}`}>
                            {new Date(p.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 border shrink-0 ${
                          p.status === 'approved'
                            ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                            : p.status === 'rejected'
                            ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                            : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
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

        <footer className={`text-center text-[11px] font-bold pt-4 ${mutedText}`}>
          layout by reyyztore
        </footer>
      </div>

      {/* Lightbox Preview Foto */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xl flex items-center justify-center p-4"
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

function LiquidGlobalStyles() {
  return (
    <style jsx global>{`
      @keyframes smoothFloat {
        from { opacity: 0; transform: translateY(16px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes liquidDrift {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(24px, -18px, 0) scale(1.06); }
      }
      .smooth-in {
        animation: smoothFloat 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      .liquid-orb {
        animation: liquidDrift 14s ease-in-out infinite;
      }
      .liquid-glass-dark {
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 100%);
        backdrop-filter: blur(28px) saturate(185%);
        -webkit-backdrop-filter: blur(28px) saturate(185%);
        border: 1px solid rgba(255, 255, 255, 0.28);
        box-shadow:
          0 20px 50px rgba(2, 8, 23, 0.45),
          inset 0 1px 1px rgba(255, 255, 255, 0.45),
          inset 0 -1px 1px rgba(255, 255, 255, 0.08);
        transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .liquid-glass-light {
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.68) 0%, rgba(255, 255, 255, 0.36) 100%);
        backdrop-filter: blur(28px) saturate(185%);
        -webkit-backdrop-filter: blur(28px) saturate(185%);
        border: 1px solid rgba(255, 255, 255, 0.85);
        box-shadow:
          0 16px 40px rgba(14, 116, 144, 0.14),
          inset 0 1.5px 1.5px rgba(255, 255, 255, 1),
          inset 0 -1px 1px rgba(255, 255, 255, 0.4);
        transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      }
    `}</style>
  );
}

function LiquidBackdrop({ preset, customBgUrl }: { preset: any; customBgUrl?: string }) {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      {customBgUrl ? (
        <>
          <div
            className="absolute inset-0 bg-cover bg-center scale-105"
            style={{ backgroundImage: `url(${customBgUrl})` }}
          />
          <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]" />
        </>
      ) : (
        <div className="absolute inset-0 transition-all duration-700" style={{ background: preset.bgStyle }} />
      )}
      <div className={`liquid-orb absolute -top-24 -left-24 w-[28rem] h-[28rem] rounded-full blur-3xl ${preset.orbs[0]}`} />
      <div
        className={`liquid-orb absolute top-1/3 -right-24 w-[32rem] h-[32rem] rounded-full blur-3xl ${preset.orbs[1]}`}
        style={{ animationDelay: '-5s' }}
      />
      <div
        className={`liquid-orb absolute -bottom-28 left-1/4 w-[26rem] h-[26rem] rounded-full blur-3xl ${preset.orbs[2]}`}
        style={{ animationDelay: '-9s' }}
      />
    </div>
  );
}
