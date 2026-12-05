'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import AdminChart from '@/components/AdminChart';
import {
  Home, Store, Star, Image as ImageIcon, Settings, Search,
  Plus, Trash2, ExternalLink, Download, LogOut, Power, Upload,
  Phone, Eye, EyeOff, CheckCircle2, XCircle, Clock, QrCode, CreditCard, Sparkles
} from 'lucide-react';

const ADMIN_THEMES: Record<string, {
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

type TabKey = 'home' | 'tenders' | 'approvals' | 'reviews' | 'qris';

export default function SuperAdminPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [tenders, setTenders] = useState<any[]>([]);
  const [allReviews, setAllReviews] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const [adminThemeKey, setAdminThemeKey] = useState<string>('azure-liquid');
  const [adminCustomBg, setAdminCustomBg] = useState<string>('');
  const [uploadingBg, setUploadingBg] = useState(false);

  const [globalSettings, setGlobalSettings] = useState<any>({
    id: 1,
    support_qris_url: '',
    support_title: 'Support Sistem Ini Seikhlasmu',
    subscription_qris_url: '',
    monthly_price: 25000,
    watermark_text: 'layout by reyyztore',
    watermark_url: 'https://wa.me/6283830108419',
  });

  const [businessName, setBusinessName] = useState('');
  const [username, setUsername] = useState('');
  const [slug, setSlug] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [initialDays, setInitialDays] = useState(30);
  const [creating, setCreating] = useState(false);

  const [filterTender, setFilterTender] = useState('all');
  const [onlyPhoto, setOnlyPhoto] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadingQris, setUploadingQris] = useState<'support' | 'subscription' | null>(null);
  const [processingPaymentId, setProcessingPaymentId] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem('reyyztore_session');
    if (!raw) { router.push('/login'); return; }
    const session = JSON.parse(raw);
    if (session.role !== 'admin') { router.push('/dashboard'); return; }

    const savedTheme = localStorage.getItem('reyyztore_admin_theme');
    const savedBg = localStorage.getItem('reyyztore_admin_bg');
    if (savedTheme && ADMIN_THEMES[savedTheme]) setAdminThemeKey(savedTheme);
    if (savedBg) setAdminCustomBg(savedBg);

    fetchAllData();
  }, [router]);

  const applyAdminTheme = (key: string, customUrl = '') => {
    setAdminThemeKey(key);
    setAdminCustomBg(customUrl);
    localStorage.setItem('reyyztore_admin_theme', key);
    localStorage.setItem('reyyztore_admin_bg', customUrl);
  };

  const handleUploadAdminBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    const fileName = `admin-bg-${Date.now()}.${file.name.split('.').pop() || 'jpg'}`;
    const { error } = await supabase.storage.from('assets').upload(fileName, file, { upsert: true });
    if (!error) {
      const { data } = supabase.storage.from('assets').getPublicUrl(fileName);
      applyAdminTheme(adminThemeKey, data.publicUrl);
    }
    setUploadingBg(false);
  };

  const fetchAllData = async () => {
    const { data: tData } = await supabase
      .from('tenders')
      .select('*')
      .eq('role', 'tender')
      .order('created_at', { ascending: false });
    if (tData) setTenders(tData);

    const { data: rData } = await supabase
      .from('reviews')
      .select('*, tenders(business_name, slug)')
      .order('created_at', { ascending: false });
    if (rData) setAllReviews(rData);

    const { data: pData } = await supabase
      .from('subscription_payments')
      .select('*, tenders(id, business_name, username, subscription_expires_at)')
      .order('created_at', { ascending: false });
    if (pData) setPayments(pData);

    const { data: sData } = await supabase
      .from('global_settings')
      .select('*')
      .eq('id', 1)
      .single();
    if (sData) setGlobalSettings((prev: any) => ({ ...prev, ...sData }));
  };

  const handleCreateTender = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinCode.length !== 6) { alert('PIN wajib 6 digit!'); return; }
    setCreating(true);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + Number(initialDays || 30));

    const { error } = await supabase.from('tenders').insert({
      business_name: businessName.trim(),
      username: username.trim().toLowerCase(),
      slug: slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      pin_code: pinCode,
      role: 'tender',
      is_active: true,
      subscription_status: 'active',
      subscription_expires_at: expiresAt.toISOString(),
      theme_config: {
        header_title: 'Bagikan Momen & Ulasanmu!',
        header_subtitle: 'Ambil foto kece dengan bingkai spesial kami dan tinggalkan ulasanmu.',
        primary_color: '#0284c7',
        bg_color: '#e0f2fe',
        dashboard_theme: 'azure-liquid',
      },
    });
    setCreating(false);
    if (error) alert(error.message);
    else {
      setBusinessName('');
      setUsername('');
      setSlug('');
      setPinCode('');
      fetchAllData();
    }
  };

  const handleApprovePayment = async (payment: any) => {
    setProcessingPaymentId(payment.id);
    const currentExpiry = payment.tenders?.subscription_expires_at
      ? new Date(payment.tenders.subscription_expires_at)
      : new Date();
    const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
    const daysToAdd = (payment.months || 1) * 30;
    baseDate.setDate(baseDate.getDate() + daysToAdd);

    const { error: pErr } = await supabase
      .from('subscription_payments')
      .update({ status: 'approved', approved_at: new Date().toISOString() })
      .eq('id', payment.id);

    if (!pErr && payment.tender_id) {
      await supabase
        .from('tenders')
        .update({
          is_active: true,
          subscription_status: 'active',
          subscription_expires_at: baseDate.toISOString(),
        })
        .eq('id', payment.tender_id);
    }

    setProcessingPaymentId(null);
    if (pErr) alert('Gagal ACC: ' + pErr.message);
    else fetchAllData();
  };

  const handleRejectPayment = async (paymentId: string) => {
    if (!confirm('Tolak bukti pembayaran ini?')) return;
    setProcessingPaymentId(paymentId);
    await supabase
      .from('subscription_payments')
      .update({ status: 'rejected' })
      .eq('id', paymentId);
    setProcessingPaymentId(null);
    fetchAllData();
  };

  const handleManualExtend = async (tender: any) => {
    const base = tender.subscription_expires_at && new Date(tender.subscription_expires_at) > new Date()
      ? new Date(tender.subscription_expires_at)
      : new Date();
    base.setDate(base.getDate() + 30);

    await supabase
      .from('tenders')
      .update({
        is_active: true,
        subscription_status: 'active',
        subscription_expires_at: base.toISOString(),
      })
      .eq('id', tender.id);
    fetchAllData();
  };

  const toggleTenderActive = async (id: string, cur: boolean) => {
    await supabase.from('tenders').update({ is_active: !cur }).eq('id', id);
    fetchAllData();
  };

  const handleDeleteTender = async (id: string, name: string) => {
    if (!confirm(`Hapus permanen "${name}"?`)) return;
    await supabase.from('tenders').delete().eq('id', id);
    fetchAllData();
  };

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>, target: 'support' | 'subscription') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQris(target);
    const fileName = `qris-${target}-${Date.now()}.${file.name.split('.').pop() || 'png'}`;

    const { error: upErr } = await supabase.storage
      .from('assets')
      .upload(fileName, file, { upsert: true, contentType: file.type });

    if (upErr) {
      alert('Gagal upload QRIS: ' + upErr.message);
      setUploadingQris(null);
      return;
    }

    const { data } = supabase.storage.from('assets').getPublicUrl(fileName);
    const updated = {
      ...globalSettings,
      id: 1,
      support_qris_url: target === 'support' ? data.publicUrl : globalSettings.support_qris_url,
      subscription_qris_url: target === 'subscription' ? data.publicUrl : globalSettings.subscription_qris_url,
      updated_at: new Date().toISOString(),
    };

    const { error: dbErr } = await supabase.from('global_settings').upsert(updated, { onConflict: 'id' });
    setGlobalSettings(updated);
    setUploadingQris(null);

    if (dbErr) alert('Upload sukses, gagal simpan DB: ' + dbErr.message);
    else alert(`Foto QRIS ${target === 'subscription' ? 'Pembayaran Langganan' : 'Support'} berhasil diperbarui!`);
  };

  const handleSaveGlobalSettings = async () => {
    const { error } = await supabase.from('global_settings').upsert({
      id: 1,
      support_qris_url: globalSettings.support_qris_url || '',
      support_title: globalSettings.support_title,
      subscription_qris_url: globalSettings.subscription_qris_url || '',
      monthly_price: Number(globalSettings.monthly_price) || 25000,
      watermark_text: globalSettings.watermark_text || 'layout by reyyztore',
      watermark_url: globalSettings.watermark_url,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' });

    if (error) alert('Gagal menyimpan: ' + error.message);
    else alert('Pengaturan Langganan, QRIS & Watermark berhasil disimpan!');
  };

  const filteredReviews = allReviews.filter((r) => {
    const matchTender = filterTender === 'all' || r.tender_id === filterTender;
    const matchPhoto = !onlyPhoto || Boolean(r.photo_url);
    const matchSearch =
      (r.whatsapp_number || '').includes(searchQuery) ||
      (r.comment || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchTender && matchPhoto && matchSearch;
  });

  const exportToCSV = () => {
    const headers = ['Waktu', 'Tender', 'WhatsApp', 'Rating', 'Komentar', 'Foto', 'Status'];
    const rows = filteredReviews.map((r) => [
      new Date(r.created_at).toLocaleString('id-ID'),
      `"${r.tenders?.business_name || '-'}"`,
      `"${r.whatsapp_number}"`,
      r.rating,
      `"${(r.comment || '').replace(/"/g, '""')}"`,
      `"${r.photo_url || '-'}"`,
      r.is_visible ? 'Tampil' : 'Hidden',
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `crm-reyyztore-${Date.now()}.csv`;
    a.click();
  };

  const pendingPayments = payments.filter((p) => p.status === 'pending');
  const photoReviewsCount = allReviews.filter((r) => r.photo_url).length;
  const avgRating = allReviews.length
    ? (allReviews.reduce((a, b) => a + b.rating, 0) / allReviews.length).toFixed(1)
    : '5.0';

  const chartData = tenders.slice(0, 7).map((t) => ({
    name: t.business_name.slice(0, 8),
    count: allReviews.filter((r) => r.tender_id === t.id).length,
  }));
  const maxChart = Math.max(...chartData.map((d) => d.count), 1);

  const navItems: { id: TabKey; label: string; icon: any; badge?: number }[] = [
    { id: 'home', label: 'Beranda', icon: Home },
    { id: 'approvals', label: 'Approve Bayar', icon: CreditCard, badge: pendingPayments.length },
    { id: 'tenders', label: 'Stand / Tender', icon: Store },
    { id: 'reviews', label: 'Ulasan & Foto', icon: Star },
    { id: 'qris', label: 'Tema, QRIS & Harga', icon: Settings },
  ];

  const getDaysRemaining = (dateStr?: string) => {
    if (!dateStr) return 0;
    const diff = new Date(dateStr).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const activePreset = ADMIN_THEMES[adminThemeKey] || ADMIN_THEMES['azure-liquid'];
  const isDark = activePreset.isDark;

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

  return (
    <div className="min-h-screen relative overflow-x-hidden pb-24 selection:bg-sky-500 selection:text-white">
      <LiquidGlobalStyles />

      {/* HD Liquid Glass Dynamic Backdrop */}
      <LiquidBackdrop preset={activePreset} customBgUrl={adminCustomBg} />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 relative z-10 space-y-5">
        {/* Top Liquid Header */}
        <header className={`smooth-in flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-[2rem] ${glassCard}`}>
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 aspect-square shrink-0 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white border border-white/70 shadow-lg flex items-center justify-center font-black text-lg">
              R
            </div>
            <div>
              <p className={`text-[11px] uppercase tracking-widest font-extrabold ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
                Reyyztore Master Control
              </p>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">Halo, Raihan!</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedText}`} />
              <input
                type="text"
                placeholder="Cari No. WA / Ulasan..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab === 'home') setActiveTab('reviews');
                }}
                className={`${glassInput} !pl-10 !py-2.5`}
              />
            </div>
            <button
              onClick={() => { localStorage.removeItem('reyyztore_session'); router.push('/login'); }}
              title="Keluar"
              className={`p-2.5 rounded-2xl ${glassBtn} hover:text-rose-400`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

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
                {item.badge ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isActive ? 'bg-white/25 text-white' : 'bg-sky-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* 4 Spatial Liquid Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: 'Menunggu ACC', value: `${pendingPayments.length} Bayar`, onClick: () => setActiveTab('approvals') },
            { label: 'Stand Aktif', value: `${tenders.filter((t) => t.is_active).length}/${tenders.length}`, onClick: () => setActiveTab('tenders') },
            { label: 'Ulasan + Foto', value: `${photoReviewsCount} Foto`, onClick: () => { setOnlyPhoto(true); setActiveTab('reviews'); } },
            { label: 'Rating Rata-rata', value: `${avgRating} ★`, onClick: () => { setOnlyPhoto(false); setActiveTab('reviews'); } },
          ].map((stat, i) => (
            <div
              key={stat.label}
              onClick={stat.onClick}
              className={`smooth-in cursor-pointer p-4 sm:p-5 rounded-3xl ${glassCard} hover:-translate-y-0.5 active:scale-[0.98]`}
              style={{ animationDelay: `${0.1 + i * 0.05}s` }}
            >
              <p className="text-xl sm:text-2xl font-black tracking-tight">{stat.value}</p>
              <p className={`text-[11px] mt-1 font-bold ${mutedText}`}>{stat.label}</p>
            </div>
          ))}
        </div>

        {/* TAB 1: BERANDA */}
        {activeTab === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <div className="lg:col-span-3 space-y-5">
              {pendingPayments.length > 0 && (
                <div className={`smooth-in p-5 rounded-3xl border backdrop-blur-3xl shadow-xl flex items-center justify-between gap-4 ${
                  isDark ? 'bg-amber-500/20 border-amber-300/40' : 'bg-amber-100/80 border-amber-400/70'
                }`}>
                  <div>
                    <p className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                      <Clock className="w-4 h-4" /> {pendingPayments.length} Pembayaran Langganan Menunggu ACC
                    </p>
                    <p className={`text-xs mt-1 ${mutedText}`}>
                      Cek bukti transfer QRIS dari pemilik stand dan aktifkan masa aktif 30 hari.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('approvals')}
                    className={`px-4 py-2.5 rounded-2xl text-xs shrink-0 ${primaryActionBtn}`}
                  >
                    Cek Sekarang
                  </button>
                </div>
              )}

              <div className={`rounded-3xl p-2 ${glassCard}`}>
                <AdminChart chartData={chartData} maxChart={maxChart} onManageClick={() => setActiveTab('tenders')} />
              </div>
            </div>

            <div className={`lg:col-span-2 p-5 rounded-[2rem] space-y-3 ${glassCard}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-black text-sm">Ulasan & Foto Terbaru</h3>
                <button onClick={() => setActiveTab('reviews')} className="text-[11px] text-sky-400 font-extrabold hover:underline">
                  Lihat Semua →
                </button>
              </div>
              {allReviews.slice(0, 5).map((r, n) => (
                <div
                  key={r.id}
                  className={`smooth-in flex items-center gap-3 p-3 rounded-2xl ${glassInner}`}
                  style={{ animationDelay: `${0.18 + n * 0.06}s` }}
                >
                  {r.photo_url ? (
                    <img
                      src={r.photo_url}
                      alt="Foto Ulasan"
                      onClick={() => setPreviewPhoto(r.photo_url)}
                      className="w-11 h-11 aspect-square rounded-xl object-cover cursor-zoom-in border border-white/70"
                    />
                  ) : (
                    <div className={`w-11 h-11 aspect-square rounded-xl flex items-center justify-center text-xs font-black text-amber-400 ${glassInner}`}>
                      {r.rating}★
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-extrabold truncate">
                      {r.tenders?.business_name || 'Stand'} • <span className="text-amber-400">{r.rating}★</span>
                    </p>
                    <p className={`text-[11px] truncate ${mutedText}`}>{r.comment || 'Tanpa komentar'}</p>
                  </div>
                </div>
              ))}
              <button
                onClick={() => setActiveTab('approvals')}
                className={`w-full py-3.5 rounded-2xl text-xs ${primaryActionBtn}`}
              >
                Buka Approve Pembayaran
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: APPROVE PEMBAYARAN */}
        {activeTab === 'approvals' && (
          <div className="space-y-4 smooth-in">
            <div className={`p-5 rounded-[2rem] flex flex-wrap items-center justify-between gap-3 ${glassCard}`}>
              <div>
                <h2 className="font-black text-base">Approval Pembayaran Langganan Bulanan</h2>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Verifikasi foto bukti transfer QRIS dari pemilik stand untuk memperpanjang masa aktif +30 hari.
                </p>
              </div>
              <span className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold ${glassInner}`}>
                Tarif: Rp {Number(globalSettings.monthly_price || 25000).toLocaleString('id-ID')}/bulan
              </span>
            </div>

            {payments.length === 0 ? (
              <div className={`p-10 rounded-3xl text-center text-xs font-semibold ${glassCard} ${mutedText}`}>
                Belum ada bukti pembayaran langganan yang masuk.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className={`p-4 rounded-[2rem] flex flex-col justify-between gap-4 ${glassCard}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black truncate">
                          {p.tenders?.business_name || 'Akun Stand'}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                            p.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                              : p.status === 'rejected'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                              : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                          }`}
                        >
                          {p.status === 'approved' ? 'ACC' : p.status === 'rejected' ? 'Ditolak' : 'Pending'}
                        </span>
                      </div>

                      <div
                        onClick={() => setPreviewPhoto(p.proof_url)}
                        className="relative h-48 rounded-2xl overflow-hidden bg-white/10 border border-white/40 cursor-zoom-in group"
                      >
                        <img src={p.proof_url} alt="Bukti QRIS" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-slate-950/80 text-white text-[10px] font-bold">
                          Klik Zoom
                        </span>
                      </div>

                      <div className={`text-xs space-y-1 ${mutedText}`}>
                        <p>Nominal: <strong className={isDark ? 'text-white' : 'text-slate-900'}>Rp {Number(p.amount).toLocaleString('id-ID')}</strong> ({p.months || 1} Bulan)</p>
                        <p className="text-[11px]">
                          Dikirim: {new Date(p.created_at).toLocaleString('id-ID')}
                        </p>
                      </div>
                    </div>

                    {p.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          disabled={processingPaymentId === p.id}
                          onClick={() => handleApprovePayment(p)}
                          className={`py-2.5 rounded-2xl text-xs flex items-center justify-center gap-1.5 ${primaryActionBtn}`}
                        >
                          <CheckCircle2 className="w-4 h-4" /> ACC (+30 Hr)
                        </button>
                        <button
                          disabled={processingPaymentId === p.id}
                          onClick={() => handleRejectPayment(p.id)}
                          className={`py-2.5 rounded-2xl text-rose-400 text-xs flex items-center justify-center gap-1.5 ${glassBtn}`}
                        >
                          <XCircle className="w-4 h-4" /> Tolak
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MANAJEMEN STAND */}
        {activeTab === 'tenders' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 smooth-in">
            <form onSubmit={handleCreateTender} className={`p-5 rounded-[2rem] space-y-3.5 h-fit ${glassCard}`}>
              <h2 className="font-black text-sm flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-sky-400" /> Tambah Akun Stand Baru
              </h2>
              <input
                type="text"
                required
                placeholder="Nama Stand / Usaha"
                value={businessName}
                onChange={(e) => {
                  setBusinessName(e.target.value);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
                }}
                className={glassInput}
              />
              <input
                type="text"
                required
                placeholder="Username Login"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={glassInput}
              />
              <input
                type="text"
                required
                placeholder="Slug URL (contoh: kopi-senja)"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={`${glassInput} font-mono`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={6}
                  required
                  placeholder="PIN 6 Digit"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                  className={`${glassInput} font-mono`}
                />
                <select
                  value={initialDays}
                  onChange={(e) => setInitialDays(Number(e.target.value))}
                  className={glassInput}
                >
                  <option value={7} className="text-slate-900">Trial 7 Hari</option>
                  <option value={30} className="text-slate-900">Aktif 30 Hari</option>
                  <option value={90} className="text-slate-900">Aktif 90 Hari</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creating}
                className={`w-full py-3.5 rounded-2xl text-xs ${primaryActionBtn}`}
              >
                {creating ? 'Menyimpan...' : 'Buat Akun Stand'}
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {tenders.map((t) => {
                const daysLeft = getDaysRemaining(t.subscription_expires_at);
                return (
                  <div
                    key={t.id}
                    className={`p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${glassCard}`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-black text-sm">{t.business_name}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            daysLeft > 0
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                              : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                          }`}
                        >
                          {daysLeft > 0 ? `Sisa ${daysLeft} Hari` : 'Expired'}
                        </span>
                      </div>
                      <p className={`text-[11px] ${mutedText}`}>
                        User: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{t.username}</strong> • PIN:{' '}
                        <strong className={isDark ? 'text-white' : 'text-slate-900'}>{t.pin_code}</strong> • /t/{t.slug}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleManualExtend(t)}
                        className={`px-3 py-2 rounded-xl text-[11px] ${glassBtn}`}
                      >
                        +30 Hr
                      </button>
                      <a
                        href={`/t/${t.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`p-2.5 rounded-xl ${glassBtn}`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => toggleTenderActive(t.id, t.is_active)}
                        className={`p-2.5 rounded-xl ${glassBtn} ${
                          t.is_active ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteTender(t.id, t.business_name)}
                        className={`p-2.5 rounded-xl text-rose-400 ${glassBtn}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: ULASAN & FOTO */}
        {activeTab === 'reviews' && (
          <div className={`p-5 rounded-[2rem] space-y-4 smooth-in ${glassCard}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={filterTender}
                  onChange={(e) => setFilterTender(e.target.value)}
                  className={`${glassInput} !w-auto !py-2.5 font-bold`}
                >
                  <option value="all" className="text-slate-900">Semua Stand</option>
                  {tenders.map((t) => (
                    <option key={t.id} value={t.id} className="text-slate-900">{t.business_name}</option>
                  ))}
                </select>
                <button
                  onClick={() => setOnlyPhoto(!onlyPhoto)}
                  className={`px-3.5 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 border transition-all duration-300 ${
                    onlyPhoto ? primaryActionBtn : glassBtn
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Hanya Foto
                </button>
              </div>

              <button
                onClick={exportToCSV}
                className={`px-4 py-2.5 rounded-2xl text-xs flex items-center gap-1.5 ${primaryActionBtn}`}
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className={`border-b border-white/15 font-extrabold ${mutedText}`}>
                    <th className="py-3 px-2">Foto</th>
                    <th className="py-3 px-2">Stand</th>
                    <th className="py-3 px-2">WhatsApp</th>
                    <th className="py-3 px-2">Rating & Komentar</th>
                    <th className="py-3 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredReviews.map((r) => (
                    <tr key={r.id} className="hover:bg-white/[0.06] transition-colors">
                      <td className="py-3 px-2">
                        {r.photo_url ? (
                          <img
                            src={r.photo_url}
                            alt=""
                            onClick={() => setPreviewPhoto(r.photo_url)}
                            className="w-12 h-12 aspect-square rounded-xl object-cover cursor-zoom-in border border-white/60"
                          />
                        ) : (
                          <span className={mutedText}>-</span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-extrabold">{r.tenders?.business_name}</td>
                      <td className="py-3 px-2 font-mono font-bold">
                        <Phone className="w-3 h-3 inline mr-1 text-sky-400" />
                        {r.whatsapp_number}
                      </td>
                      <td className="py-3 px-2">
                        <span className="font-black text-amber-400">{r.rating}★</span> — {r.comment}
                      </td>
                      <td className="py-3 px-2">
                        {r.is_visible ? (
                          <Eye className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <EyeOff className={`w-4 h-4 ${mutedText}`} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: TEMA DASHBOARD, QRIS & HARGA */}
        {activeTab === 'qris' && (
          <div className="space-y-5 smooth-in">
            {/* Pengaturan Tema & Background Admin */}
            <div className={`p-6 rounded-[2rem] space-y-4 ${glassCard}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-sky-400" />
                  <h2 className="font-black text-base">Tema & Background Master Dashboard</h2>
                </div>
                {adminCustomBg && (
                  <button
                    type="button"
                    onClick={() => applyAdminTheme(adminThemeKey, '')}
                    className={`px-3 py-1.5 rounded-xl text-xs text-rose-400 ${glassBtn}`}
                  >
                    Hapus Wallpaper Custom
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {Object.entries(ADMIN_THEMES).map(([key, item]) => {
                  const selected = adminThemeKey === key && !adminCustomBg;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyAdminTheme(key, '')}
                      className={`p-3.5 rounded-2xl text-left border backdrop-blur-2xl flex items-center gap-2.5 transition-all duration-300 ${
                        selected
                          ? 'border-sky-400 bg-sky-500/25 shadow-[0_0_22px_rgba(14,165,233,0.35)] scale-[1.02]'
                          : glassInner
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full shrink-0 border border-white/70"
                        style={{ background: item.swatch }}
                      />
                      <span className="text-[11px] font-extrabold leading-tight">{item.name}</span>
                    </button>
                  );
                })}

                <label className={`p-3.5 rounded-2xl cursor-pointer text-xs flex items-center justify-center gap-2 ${glassBtn}`}>
                  <Upload className="w-4 h-4 text-sky-400" />
                  <span>{uploadingBg ? 'Mengunggah...' : 'Wallpaper HD'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadAdminBg} className="hidden" />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className={`p-6 rounded-[2rem] space-y-4 ${glassCard}`}>
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-sky-400" />
                  <h2 className="font-black text-base">QRIS Pembayaran Langganan Bulanan</h2>
                </div>
                <p className={`text-xs ${mutedText}`}>
                  Foto QRIS ini muncul di dashboard pemilik stand saat mereka memperpanjang langganan bulanan.
                </p>

                <label className={`flex items-center justify-center gap-2 p-4 rounded-2xl cursor-pointer text-xs ${glassBtn}`}>
                  <Upload className="w-4 h-4 text-sky-400" />
                  {uploadingQris === 'subscription' ? 'Mengunggah QRIS Langganan...' : 'Upload Foto QRIS Pembayaran'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadQris(e, 'subscription')}
                    className="hidden"
                  />
                </label>

                {globalSettings.subscription_qris_url ? (
                  <div className="bg-white p-3.5 rounded-3xl w-52 mx-auto shadow-2xl border-2 border-white text-center text-slate-900">
                    <img src={globalSettings.subscription_qris_url} alt="QRIS Langganan" className="w-full h-auto object-contain rounded-2xl" />
                    <p className="text-[10px] font-black text-emerald-700 mt-2">✓ QRIS Pembayaran Aktif</p>
                  </div>
                ) : (
                  <p className={`text-xs text-center py-4 ${mutedText}`}>Belum ada foto QRIS pembayaran.</p>
                )}

                <div>
                  <label className={`text-[11px] font-extrabold block mb-1.5 ${mutedText}`}>Harga Langganan per Bulan (Rp)</label>
                  <input
                    type="number"
                    value={globalSettings.monthly_price || 25000}
                    onChange={(e) => setGlobalSettings({ ...globalSettings, monthly_price: Number(e.target.value) })}
                    className={glassInput}
                  />
                </div>
              </div>

              <div className={`p-6 rounded-[2rem] space-y-4 ${glassCard}`}>
                <h2 className="font-black text-base">QRIS Support & Footer Attribution</h2>

                <label className={`flex items-center justify-center gap-2 p-4 rounded-2xl cursor-pointer text-xs ${glassBtn}`}>
                  <Upload className="w-4 h-4 text-sky-400" />
                  {uploadingQris === 'support' ? 'Mengunggah QRIS Support...' : 'Upload Foto QRIS Support'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadQris(e, 'support')}
                    className="hidden"
                  />
                </label>

                {globalSettings.support_qris_url && (
                  <div className="bg-white p-3 rounded-3xl w-40 mx-auto shadow-2xl border-2 border-white text-center text-slate-900">
                    <img src={globalSettings.support_qris_url} alt="QRIS Support" className="w-full h-auto object-contain rounded-2xl" />
                    <p className="text-[10px] font-bold mt-1">QRIS Support Aktif</p>
                  </div>
                )}

                <input
                  type="text"
                  value={globalSettings.support_title}
                  onChange={(e) => setGlobalSettings({ ...globalSettings, support_title: e.target.value })}
                  placeholder="Judul Pop-up Support"
                  className={glassInput}
                />
                <input
                  type="text"
                  value={globalSettings.watermark_text}
                  onChange={(e) => setGlobalSettings({ ...globalSettings, watermark_text: e.target.value })}
                  placeholder="Teks Footer (layout by reyyztore)"
                  className={glassInput}
                />
                <input
                  type="text"
                  value={globalSettings.watermark_url}
                  onChange={(e) => setGlobalSettings({ ...globalSettings, watermark_url: e.target.value })}
                  placeholder="Link WhatsApp / Profil"
                  className={glassInput}
                />

                <button
                  onClick={handleSaveGlobalSettings}
                  className={`w-full py-3.5 rounded-2xl text-xs ${primaryActionBtn}`}
                >
                  Simpan Semua Pengaturan
                </button>
              </div>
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
