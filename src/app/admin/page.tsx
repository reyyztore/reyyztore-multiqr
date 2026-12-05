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

type TabKey = 'home' | 'tenders' | 'approvals' | 'reviews' | 'qris';

export default function SuperAdminPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [tenders, setTenders] = useState<any[]>([]);
  const [allReviews, setAllReviews] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const [globalSettings, setGlobalSettings] = useState<any>({
    id: 1,
    support_qris_url: '',
    support_title: 'Support Sistem Ini Seikhlasmu',
    subscription_qris_url: '',
    monthly_price: 25000,
    watermark_text: 'layout by reyyztore',
    watermark_url: 'https://wa.me/6283830108419',
  });

  // Form tambah tender baru
  const [businessName, setBusinessName] = useState('');
  const [username, setUsername] = useState('');
  const [slug, setSlug] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [initialDays, setInitialDays] = useState(30);
  const [creating, setCreating] = useState(false);

  // Filter & upload state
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
    fetchAllData();
  }, [router]);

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

  // Buat akun tender baru dengan masa aktif langganan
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

  // ACC Pembayaran Langganan -> Tambah +30 hari (atau kelipatan bulan) & aktifkan akun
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

  // Tolak Pembayaran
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

  // Perpanjang manual 30 hari dari list tender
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

  // Upload Foto QRIS (Bisa untuk QRIS Pembayaran Langganan maupun QRIS Support)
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
    { id: 'qris', label: 'QRIS & Harga', icon: Settings },
  ];

  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];

  const getDaysRemaining = (dateStr?: string) => {
    if (!dateStr) return 0;
    const diff = new Date(dateStr).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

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

      {/* Ambient Glow Orbs */}
      <div className="fixed -top-28 -left-24 w-96 h-96 bg-indigo-500/25 rounded-full blur-[130px] pointer-events-none" />
      <div className="fixed top-1/3 -right-24 w-96 h-96 bg-cyan-500/20 rounded-full blur-[130px] pointer-events-none" />
      <div className="fixed bottom-0 left-1/3 w-80 h-80 bg-fuchsia-500/15 rounded-full blur-[130px] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 pt-6 relative z-10 space-y-6">
        {/* Top Glass Header */}
        <header className="rise-in flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-2xl shadow-2xl">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Sparkle />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider font-bold text-cyan-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Reyyztore Master Control
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">Halo, Raihan!</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari No. WA / Ulasan..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab === 'home') setActiveTab('reviews');
                }}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-cyan-400 transition"
              />
            </div>
            <button
              onClick={() => { localStorage.removeItem('reyyztore_session'); router.push('/login'); }}
              title="Keluar"
              className="p-2.5 rounded-2xl bg-white/10 border border-white/15 hover:bg-rose-500/25 hover:border-rose-400/40 text-white/80 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Glass Pill Navigation Bar */}
        <nav className="rise-in flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar" style={{ animationDelay: '0.08s' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xl scale-[1.02]'
                    : 'bg-white/10 text-white/75 border border-white/15 hover:bg-white/20'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    isActive ? 'bg-rose-500 text-white' : 'bg-amber-400 text-slate-950'
                  }`}>
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* 4 Glass Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: 'Menunggu ACC', value: `${pendingPayments.length} Bayar`, accent: 'from-amber-400/30 to-orange-500/20', onClick: () => setActiveTab('approvals') },
            { label: 'Stand Aktif', value: `${tenders.filter((t) => t.is_active).length}/${tenders.length}`, accent: 'from-cyan-400/25 to-blue-500/20', onClick: () => setActiveTab('tenders') },
            { label: 'Ulasan + Foto', value: `${photoReviewsCount} Foto`, accent: 'from-fuchsia-400/25 to-purple-500/20', onClick: () => { setOnlyPhoto(true); setActiveTab('reviews'); } },
            { label: 'Rating Rata-rata', value: `${avgRating} ★`, accent: 'from-emerald-400/25 to-teal-500/20', onClick: () => { setOnlyPhoto(false); setActiveTab('reviews'); } },
          ].map((stat, i) => (
            <div
              key={stat.label}
              onClick={stat.onClick}
              className={`rise-in cursor-pointer p-4 sm:p-5 rounded-3xl bg-gradient-to-br ${stat.accent} border border-white/15 backdrop-blur-xl hover:scale-[1.02] active:scale-95 transition shadow-lg`}
              style={{ animationDelay: `${0.12 + i * 0.06}s` }}
            >
              <p className="text-xl sm:text-2xl font-extrabold tracking-tight">{stat.value}</p>
              <p className="text-[11px] text-white/65 mt-1 font-medium">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* TAB 1: BERANDA / OVERVIEW */}
        {activeTab === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <div className="lg:col-span-3 space-y-5">
              {/* Alert Antrean Pembayaran Pending jika ada */}
              {pendingPayments.length > 0 && (
                <div className="rise-in p-5 rounded-3xl bg-amber-400/15 border border-amber-300/30 backdrop-blur-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                      <Clock className="w-4 h-4" /> {pendingPayments.length} Pembayaran Langganan Menunggu ACC
                    </p>
                    <p className="text-xs text-white/75 mt-1">
                      Cek bukti transfer QRIS dari pemilik stand dan aktifkan masa aktif 30 hari.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('approvals')}
                    className="px-4 py-2.5 rounded-2xl bg-white text-slate-900 font-extrabold text-xs shrink-0 hover:scale-105 transition"
                  >
                    Cek Sekarang
                  </button>
                </div>
              )}

              <AdminChart chartData={chartData} maxChart={maxChart} onManageClick={() => setActiveTab('tenders')} />
            </div>

            {/* Ulasan Terbaru dengan Foto */}
            <div className="lg:col-span-2 p-5 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm">Ulasan & Foto Terbaru</h3>
                <button onClick={() => setActiveTab('reviews')} className="text-[11px] text-cyan-300 font-bold">
                  Lihat Semua →
                </button>
              </div>
              {allReviews.slice(0, 5).map((r, n) => (
                <div
                  key={r.id}
                  className="rise-in flex items-center gap-3 p-3 rounded-2xl bg-white/10 border border-white/15 hover:bg-white/15 transition"
                  style={{ animationDelay: `${0.2 + n * 0.07}s` }}
                >
                  {r.photo_url ? (
                    <img
                      src={r.photo_url}
                      alt="Foto Ulasan"
                      onClick={() => setPreviewPhoto(r.photo_url)}
                      className="w-11 h-11 rounded-xl object-cover cursor-zoom-in border border-white/20"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center text-xs font-extrabold text-amber-300">
                      {r.rating}★
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">
                      {r.tenders?.business_name || 'Stand'} • <span className="text-amber-300">{r.rating}★</span>
                    </p>
                    <p className="text-[11px] text-white/65 truncate">{r.comment || 'Tanpa komentar'}</p>
                  </div>
                </div>
              ))}
              <button
                onClick={() => setActiveTab('approvals')}
                className="w-full py-3.5 rounded-2xl bg-white text-slate-900 font-extrabold text-xs hover:scale-[1.01] active:scale-95 transition shadow-xl"
              >
                Buka {activeNav.label === 'Beranda' ? 'Approve Pembayaran' : activeNav.label}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: APPROVE PEMBAYARAN LANGGANAN */}
        {activeTab === 'approvals' && (
          <div className="space-y-4">
            <div className="p-5 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-base">Approval Pembayaran Langganan Bulanan</h2>
                <p className="text-xs text-white/65 mt-0.5">
                  Verifikasi foto bukti transfer QRIS dari pemilik stand untuk memperpanjang masa aktif +30 hari.
                </p>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-300 text-xs font-bold">
                Tarif: Rp {Number(globalSettings.monthly_price || 25000).toLocaleString('id-ID')}/bulan
              </span>
            </div>

            {payments.length === 0 ? (
              <div className="p-10 rounded-3xl bg-white/10 border border-white/15 text-center text-xs text-white/60">
                Belum ada bukti pembayaran langganan yang masuk.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="rise-in p-4 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold truncate">
                          {p.tenders?.business_name || 'Akun Stand'}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                            p.status === 'approved'
                              ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/30'
                              : p.status === 'rejected'
                              ? 'bg-rose-500/25 text-rose-300 border border-rose-400/30'
                              : 'bg-amber-400/25 text-amber-300 border border-amber-300/30'
                          }`}
                        >
                          {p.status === 'approved' ? 'ACC' : p.status === 'rejected' ? 'Ditolak' : 'Pending'}
                        </span>
                      </div>

                      {/* Foto Bukti Transfer QRIS */}
                      <div
                        onClick={() => setPreviewPhoto(p.proof_url)}
                        className="relative h-48 rounded-2xl overflow-hidden bg-black/40 border border-white/15 cursor-zoom-in group"
                      >
                        <img src={p.proof_url} alt="Bukti QRIS" className="w-full h-full object-cover group-hover:scale-105 transition" />
                        <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/70 text-[10px] font-bold">
                          Klik Zoom
                        </span>
                      </div>

                      <div className="text-xs space-y-1 text-white/80">
                        <p>Nominal: <strong className="text-white">Rp {Number(p.amount).toLocaleString('id-ID')}</strong> ({p.months || 1} Bulan)</p>
                        <p className="text-[11px] text-white/55">
                          Dikirim: {new Date(p.created_at).toLocaleString('id-ID')}
                        </p>
                      </div>
                    </div>

                    {p.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          disabled={processingPaymentId === p.id}
                          onClick={() => handleApprovePayment(p)}
                          className="py-2.5 rounded-2xl bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 hover:brightness-110 transition"
                        >
                          <CheckCircle2 className="w-4 h-4" /> ACC (+30 Hari)
                        </button>
                        <button
                          disabled={processingPaymentId === p.id}
                          onClick={() => handleRejectPayment(p.id)}
                          className="py-2.5 rounded-2xl bg-white/10 hover:bg-rose-500/30 text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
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

        {/* TAB 3: MANAJEMEN STAND / TENDER & MASA AKTIF */}
        {activeTab === 'tenders' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form onSubmit={handleCreateTender} className="p-5 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl space-y-3.5 h-fit">
              <h2 className="font-extrabold text-sm flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-cyan-300" /> Tambah Akun Stand Baru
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
                className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-white placeholder:text-white/40"
              />
              <input
                type="text"
                required
                placeholder="Username Login"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-white placeholder:text-white/40"
              />
              <input
                type="text"
                required
                placeholder="Slug URL (contoh: kopi-senja)"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-cyan-300 font-mono placeholder:text-white/40"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={6}
                  required
                  placeholder="PIN 6 Digit"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-white font-mono placeholder:text-white/40"
                />
                <select
                  value={initialDays}
                  onChange={(e) => setInitialDays(Number(e.target.value))}
                  className="w-full px-3 py-3 bg-slate-900 border border-white/15 rounded-2xl text-xs text-white"
                >
                  <option value={7}>Trial 7 Hari</option>
                  <option value={30}>Aktif 30 Hari</option>
                  <option value={90}>Aktif 90 Hari</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creating}
                className="w-full py-3.5 bg-white text-slate-900 font-extrabold rounded-2xl text-xs hover:scale-[1.01] transition shadow-xl"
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
                    className="p-4 sm:p-5 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-sm">{t.business_name}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            daysLeft > 0
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                          }`}
                        >
                          {daysLeft > 0 ? `Sisa ${daysLeft} Hari` : 'Expired'}
                        </span>
                      </div>
                      <p className="text-[11px] text-white/65">
                        User: <strong className="text-white">{t.username}</strong> • PIN:{' '}
                        <strong className="text-cyan-300">{t.pin_code}</strong> • /t/{t.slug}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleManualExtend(t)}
                        title="Tambah +30 Hari"
                        className="px-3 py-2 rounded-xl bg-emerald-400/20 border border-emerald-300/30 text-emerald-200 text-[11px] font-bold hover:bg-emerald-400/30 transition"
                      >
                        +30 Hr
                      </button>
                      <a
                        href={`/t/${t.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => toggleTenderActive(t.id, t.is_active)}
                        className={`p-2.5 rounded-xl transition ${
                          t.is_active ? 'bg-white/10 text-emerald-300' : 'bg-rose-500/25 text-rose-300'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteTender(t.id, t.business_name)}
                        className="p-2.5 rounded-xl bg-white/10 hover:bg-rose-500/40 transition"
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

        {/* TAB 4: ULASAN & GALERI FOTO PELANGGAN */}
        {activeTab === 'reviews' && (
          <div className="p-5 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={filterTender}
                  onChange={(e) => setFilterTender(e.target.value)}
                  className="px-4 py-2.5 bg-slate-900/90 border border-white/15 rounded-2xl text-xs text-white"
                >
                  <option value="all">Semua Stand</option>
                  {tenders.map((t) => (
                    <option key={t.id} value={t.id}>{t.business_name}</option>
                  ))}
                </select>
                <button
                  onClick={() => setOnlyPhoto(!onlyPhoto)}
                  className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 border transition ${
                    onlyPhoto
                      ? 'bg-white text-slate-900 border-white'
                      : 'bg-white/10 text-white/80 border-white/15'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Hanya Foto
                </button>
              </div>

              <button
                onClick={exportToCSV}
                className="px-4 py-2.5 bg-emerald-400 rounded-2xl text-xs font-extrabold text-slate-950 flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/15 text-white/55">
                    <th className="py-3 px-2">Foto</th>
                    <th className="py-3 px-2">Stand</th>
                    <th className="py-3 px-2">WhatsApp</th>
                    <th className="py-3 px-2">Rating & Komentar</th>
                    <th className="py-3 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredReviews.map((r) => (
                    <tr key={r.id} className="hover:bg-white/5">
                      <td className="py-3 px-2">
                        {r.photo_url ? (
                          <img
                            src={r.photo_url}
                            alt=""
                            onClick={() => setPreviewPhoto(r.photo_url)}
                            className="w-12 h-12 rounded-xl object-cover cursor-zoom-in border border-white/20"
                          />
                        ) : (
                          <span className="text-white/30">-</span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-bold text-cyan-300">{r.tenders?.business_name}</td>
                      <td className="py-3 px-2 font-mono text-emerald-300">
                        <Phone className="w-3 h-3 inline mr-1" />
                        {r.whatsapp_number}
                      </td>
                      <td className="py-3 px-2">
                        <span className="font-extrabold text-amber-300">{r.rating}★</span> — {r.comment}
                      </td>
                      <td className="py-3 px-2">
                        {r.is_visible ? (
                          <Eye className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-white/40" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: UPLOAD FOTO QRIS PEMBAYARAN LANGGANAN & SUPPORT */}
        {activeTab === 'qris' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Kartu 1: QRIS Pembayaran Langganan Bulanan */}
            <div className="p-6 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl space-y-4">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-cyan-300" />
                <h2 className="font-extrabold text-base">QRIS Pembayaran Langganan Bulanan</h2>
              </div>
              <p className="text-xs text-white/65">
                Foto QRIS ini akan muncul di dashboard pemilik stand saat mereka melakukan perpanjangan langganan bulanan.
              </p>

              <label className="flex items-center justify-center gap-2 p-4 border border-dashed border-white/25 rounded-2xl cursor-pointer text-xs font-bold hover:border-cyan-300 hover:bg-white/5 transition">
                <Upload className="w-4 h-4 text-cyan-300" />
                {uploadingQris === 'subscription' ? 'Mengunggah QRIS Langganan...' : 'Upload Foto QRIS Pembayaran'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadQris(e, 'subscription')}
                  className="hidden"
                />
              </label>

              {globalSettings.subscription_qris_url ? (
                <div className="bg-white p-3.5 rounded-2xl w-52 mx-auto shadow-2xl text-center">
                  <img src={globalSettings.subscription_qris_url} alt="QRIS Langganan" className="w-full h-auto rounded-xl" />
                  <p className="text-[10px] font-extrabold text-emerald-600 mt-2">✓ QRIS Pembayaran Aktif</p>
                </div>
              ) : (
                <p className="text-xs text-center text-white/45 py-4">Belum ada foto QRIS pembayaran yang diupload.</p>
              )}

              <div>
                <label className="text-[11px] font-bold text-white/70 block mb-1.5">Harga Langganan per Bulan (Rp)</label>
                <input
                  type="number"
                  value={globalSettings.monthly_price || 25000}
                  onChange={(e) => setGlobalSettings({ ...globalSettings, monthly_price: Number(e.target.value) })}
                  className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-sm font-bold text-white"
                />
              </div>
            </div>

            {/* Kartu 2: QRIS Support & Watermark */}
            <div className="p-6 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-xl space-y-4">
              <h2 className="font-extrabold text-base">QRIS Support & Footer Attribution</h2>

              <label className="flex items-center justify-center gap-2 p-4 border border-dashed border-white/25 rounded-2xl cursor-pointer text-xs font-bold hover:border-amber-300 hover:bg-white/5 transition">
                <Upload className="w-4 h-4 text-amber-300" />
                {uploadingQris === 'support' ? 'Mengunggah QRIS Support...' : 'Upload Foto QRIS Support'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadQris(e, 'support')}
                  className="hidden"
                />
              </label>

              {globalSettings.support_qris_url && (
                <div className="bg-white p-3 rounded-2xl w-40 mx-auto shadow-xl text-center">
                  <img src={globalSettings.support_qris_url} alt="QRIS Support" className="w-full h-auto rounded-xl" />
                  <p className="text-[10px] font-bold text-slate-700 mt-1">QRIS Support Aktif</p>
                </div>
              )}

              <input
                type="text"
                value={globalSettings.support_title}
                onChange={(e) => setGlobalSettings({ ...globalSettings, support_title: e.target.value })}
                placeholder="Judul Pop-up Support"
                className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-white"
              />
              <input
                type="text"
                value={globalSettings.watermark_text}
                onChange={(e) => setGlobalSettings({ ...globalSettings, watermark_text: e.target.value })}
                placeholder="Teks Footer (layout by reyyztore)"
                className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-white"
              />
              <input
                type="text"
                value={globalSettings.watermark_url}
                onChange={(e) => setGlobalSettings({ ...globalSettings, watermark_url: e.target.value })}
                placeholder="Link WhatsApp / Profil"
                className="w-full px-4 py-3 bg-white/10 border border-white/15 rounded-2xl text-xs text-cyan-300"
              />

              <button
                onClick={handleSaveGlobalSettings}
                className="w-full py-3.5 bg-white text-slate-900 font-extrabold rounded-2xl text-xs shadow-xl hover:scale-[1.01] transition"
              >
                Simpan Semua Pengaturan
              </button>
            </div>
          </div>
        )}

        <footer className="text-center text-[11px] text-white/40 pt-4">
          layout by reyyztore
        </footer>
      </div>

      {/* Lightbox Zoom Foto (Bukti Bayar QRIS & Foto Ulasan) */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <img
            src={previewPhoto}
            alt="Preview"
            className="max-w-full max-h-[85vh] rounded-3xl border border-white/20 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

function Sparkle() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z" />
    </svg>
  );
}
