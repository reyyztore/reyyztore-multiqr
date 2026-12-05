'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import AdminChart from '@/components/AdminChart';
import {
  Home, Store, Star, Image as ImageIcon, Settings, Search,
  Plus, Trash2, ExternalLink, Download, LogOut, Power, Upload,
  Phone, Eye, EyeOff, CheckCircle2, XCircle, Clock, QrCode, CreditCard
} from 'lucide-react';

const BG_IMAGE = '';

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
    { id: 'qris', label: 'QRIS & Harga', icon: Settings },
  ];

  const getDaysRemaining = (dateStr?: string) => {
    if (!dateStr) return 0;
    const diff = new Date(dateStr).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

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
        {/* Top Spatial Header */}
        <header className={`smooth-in flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-[2rem] ${spatialGlass}`}>
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 aspect-square shrink-0 rounded-2xl bg-[#3a2820] text-[#fff8f0] border border-white/80 shadow-md flex items-center justify-center font-black text-lg">
              R
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-widest font-extrabold text-[#785a4b]">
                Reyyztore Master Control
              </p>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#2d1f18]">Halo, Raihan!</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#785a4b] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari No. WA / Ulasan..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab === 'home') setActiveTab('reviews');
                }}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/55 focus:bg-white/85 border border-white/75 backdrop-blur-xl text-xs text-[#2d1f18] placeholder:text-[#785a4b]/65 focus:outline-none transition-all duration-300"
              />
            </div>
            <button
              onClick={() => { localStorage.removeItem('reyyztore_session'); router.push('/login'); }}
              title="Keluar"
              className="p-2.5 rounded-2xl bg-white/50 hover:bg-rose-500/20 border border-white/75 backdrop-blur-xl text-[#4a3126] hover:text-rose-700 transition-all duration-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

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
                  {item.badge ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        isActive ? 'bg-amber-400 text-[#2d1f18]' : 'bg-[#3a2820] text-[#fff8f0]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
                {idx < navItems.length - 1 && <Divider />}
              </div>
            );
          })}
        </nav>

        {/* 4 Spatial Metric Cards */}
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
              className={`smooth-in cursor-pointer p-4 sm:p-5 rounded-3xl ${spatialGlass} hover:bg-white/65 hover:-translate-y-0.5 active:scale-[0.98]`}
              style={{ animationDelay: `${0.1 + i * 0.05}s` }}
            >
              <p className="text-xl sm:text-2xl font-black tracking-tight text-[#2d1f18]">{stat.value}</p>
              <p className="text-[11px] text-[#6b4c3a] mt-1 font-bold">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* TAB 1: BERANDA */}
        {activeTab === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <div className="lg:col-span-3 space-y-5">
              {pendingPayments.length > 0 && (
                <div className="smooth-in p-5 rounded-3xl bg-amber-100/75 border border-amber-300/80 backdrop-blur-2xl shadow-lg flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                      <Clock className="w-4 h-4" /> {pendingPayments.length} Pembayaran Langganan Menunggu ACC
                    </p>
                    <p className="text-xs text-[#4a3126] mt-1">
                      Cek bukti transfer QRIS dari pemilik stand dan aktifkan masa aktif 30 hari.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('approvals')}
                    className="px-4 py-2.5 rounded-2xl bg-[#3a2820] text-[#fff8f0] font-extrabold text-xs shrink-0 hover:scale-105 transition-transform duration-300"
                  >
                    Cek Sekarang
                  </button>
                </div>
              )}

              <div className={`rounded-3xl p-2 ${spatialGlass}`}>
                <AdminChart chartData={chartData} maxChart={maxChart} onManageClick={() => setActiveTab('tenders')} />
              </div>
            </div>

            <div className={`lg:col-span-2 p-5 rounded-[2rem] space-y-3 ${spatialGlass}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-black text-sm text-[#2d1f18]">Ulasan & Foto Terbaru</h3>
                <button onClick={() => setActiveTab('reviews')} className="text-[11px] text-[#6b4c3a] font-extrabold hover:underline">
                  Lihat Semua →
                </button>
              </div>
              {allReviews.slice(0, 5).map((r, n) => (
                <div
                  key={r.id}
                  className="smooth-in flex items-center gap-3 p-3 rounded-2xl bg-white/55 border border-white/75 hover:bg-white/80 transition-all duration-300"
                  style={{ animationDelay: `${0.18 + n * 0.06}s` }}
                >
                  {r.photo_url ? (
                    <img
                      src={r.photo_url}
                      alt="Foto Ulasan"
                      onClick={() => setPreviewPhoto(r.photo_url)}
                      className="w-11 h-11 aspect-square rounded-xl object-cover cursor-zoom-in border border-white"
                    />
                  ) : (
                    <div className="w-11 h-11 aspect-square rounded-xl bg-white/75 flex items-center justify-center text-xs font-black text-amber-700">
                      {r.rating}★
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-extrabold text-[#2d1f18] truncate">
                      {r.tenders?.business_name || 'Stand'} • <span className="text-amber-700">{r.rating}★</span>
                    </p>
                    <p className="text-[11px] text-[#6b4c3a] truncate">{r.comment || 'Tanpa komentar'}</p>
                  </div>
                </div>
              ))}
              <button
                onClick={() => setActiveTab('approvals')}
                className="w-full py-3.5 rounded-2xl bg-[#3a2820] hover:bg-[#2d1f18] text-[#fff8f0] font-extrabold text-xs transition-all duration-300 shadow-lg active:scale-95"
              >
                Buka Approve Pembayaran
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: APPROVE PEMBAYARAN */}
        {activeTab === 'approvals' && (
          <div className="space-y-4 smooth-in">
            <div className={`p-5 rounded-[2rem] flex flex-wrap items-center justify-between gap-3 ${spatialGlass}`}>
              <div>
                <h2 className="font-black text-base text-[#2d1f18]">Approval Pembayaran Langganan Bulanan</h2>
                <p className="text-xs text-[#6b4c3a] mt-0.5">
                  Verifikasi foto bukti transfer QRIS dari pemilik stand untuk memperpanjang masa aktif +30 hari.
                </p>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-white/65 border border-white text-[#3a2820] text-xs font-extrabold">
                Tarif: Rp {Number(globalSettings.monthly_price || 25000).toLocaleString('id-ID')}/bulan
              </span>
            </div>

            {payments.length === 0 ? (
              <div className={`p-10 rounded-3xl text-center text-xs font-semibold text-[#6b4c3a] ${spatialGlass}`}>
                Belum ada bukti pembayaran langganan yang masuk.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className={`p-4 rounded-[2rem] flex flex-col justify-between gap-4 ${spatialGlass}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[#2d1f18] truncate">
                          {p.tenders?.business_name || 'Akun Stand'}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                            p.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-900 border-emerald-600/30'
                              : p.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-900 border-rose-600/30'
                              : 'bg-amber-500/20 text-amber-900 border-amber-600/30'
                          }`}
                        >
                          {p.status === 'approved' ? 'ACC' : p.status === 'rejected' ? 'Ditolak' : 'Pending'}
                        </span>
                      </div>

                      <div
                        onClick={() => setPreviewPhoto(p.proof_url)}
                        className="relative h-48 rounded-2xl overflow-hidden bg-white/60 border border-white cursor-zoom-in group"
                      >
                        <img src={p.proof_url} alt="Bukti QRIS" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-[#2d1f18]/80 text-white text-[10px] font-bold">
                          Klik Zoom
                        </span>
                      </div>

                      <div className="text-xs space-y-1 text-[#4a3126]">
                        <p>Nominal: <strong className="text-[#2d1f18]">Rp {Number(p.amount).toLocaleString('id-ID')}</strong> ({p.months || 1} Bulan)</p>
                        <p className="text-[11px] text-[#785a4b]">
                          Dikirim: {new Date(p.created_at).toLocaleString('id-ID')}
                        </p>
                      </div>
                    </div>

                    {p.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          disabled={processingPaymentId === p.id}
                          onClick={() => handleApprovePayment(p)}
                          className="py-2.5 rounded-2xl bg-[#3a2820] text-[#fff8f0] font-extrabold text-xs flex items-center justify-center gap-1.5 hover:bg-[#2d1f18] transition-all duration-300"
                        >
                          <CheckCircle2 className="w-4 h-4" /> ACC (+30 Hr)
                        </button>
                        <button
                          disabled={processingPaymentId === p.id}
                          onClick={() => handleRejectPayment(p.id)}
                          className={`py-2.5 rounded-2xl text-rose-700 text-xs flex items-center justify-center gap-1.5 ${glassPillBtn}`}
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
            <form onSubmit={handleCreateTender} className={`p-5 rounded-[2rem] space-y-3.5 h-fit ${spatialGlass}`}>
              <h2 className="font-black text-sm text-[#2d1f18] flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Tambah Akun Stand Baru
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
                  <option value={7}>Trial 7 Hari</option>
                  <option value={30}>Aktif 30 Hari</option>
                  <option value={90}>Aktif 90 Hari</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creating}
                className="w-full py-3.5 bg-[#3a2820] hover:bg-[#2d1f18] text-[#fff8f0] font-extrabold rounded-2xl text-xs transition-all duration-300 shadow-lg active:scale-95"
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
                    className={`p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${spatialGlass}`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-black text-sm text-[#2d1f18]">{t.business_name}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            daysLeft > 0
                              ? 'bg-emerald-500/15 text-emerald-900 border-emerald-600/30'
                              : 'bg-rose-500/15 text-rose-900 border-rose-600/30'
                          }`}
                        >
                          {daysLeft > 0 ? `Sisa ${daysLeft} Hari` : 'Expired'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6b4c3a]">
                        User: <strong className="text-[#2d1f18]">{t.username}</strong> • PIN:{' '}
                        <strong className="text-[#2d1f18]">{t.pin_code}</strong> • /t/{t.slug}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleManualExtend(t)}
                        className={`px-3 py-2 rounded-xl text-[11px] ${glassPillBtn}`}
                      >
                        +30 Hr
                      </button>
                      <a
                        href={`/t/${t.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`p-2.5 rounded-xl ${glassPillBtn}`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => toggleTenderActive(t.id, t.is_active)}
                        className={`p-2.5 rounded-xl ${glassPillBtn} ${
                          t.is_active ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteTender(t.id, t.business_name)}
                        className={`p-2.5 rounded-xl text-rose-700 ${glassPillBtn}`}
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
          <div className={`p-5 rounded-[2rem] space-y-4 smooth-in ${spatialGlass}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={filterTender}
                  onChange={(e) => setFilterTender(e.target.value)}
                  className="px-4 py-2.5 bg-white/60 border border-white/80 backdrop-blur-xl rounded-2xl text-xs font-bold text-[#2d1f18]"
                >
                  <option value="all">Semua Stand</option>
                  {tenders.map((t) => (
                    <option key={t.id} value={t.id}>{t.business_name}</option>
                  ))}
                </select>
                <button
                  onClick={() => setOnlyPhoto(!onlyPhoto)}
                  className={`px-3.5 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 border transition-all duration-300 ${
                    onlyPhoto
                      ? 'bg-[#3a2820] text-[#fff8f0] border-[#3a2820]'
                      : 'bg-white/55 text-[#2d1f18] border-white/75'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Hanya Foto
                </button>
              </div>

              <button
                onClick={exportToCSV}
                className="px-4 py-2.5 bg-[#3a2820] text-[#fff8f0] rounded-2xl text-xs font-extrabold flex items-center gap-1.5 shadow-md"
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#785a4b]/20 text-[#6b4c3a] font-extrabold">
                    <th className="py-3 px-2">Foto</th>
                    <th className="py-3 px-2">Stand</th>
                    <th className="py-3 px-2">WhatsApp</th>
                    <th className="py-3 px-2">Rating & Komentar</th>
                    <th className="py-3 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#785a4b]/10">
                  {filteredReviews.map((r) => (
                    <tr key={r.id} className="hover:bg-white/35 transition-colors">
                      <td className="py-3 px-2">
                        {r.photo_url ? (
                          <img
                            src={r.photo_url}
                            alt=""
                            onClick={() => setPreviewPhoto(r.photo_url)}
                            className="w-12 h-12 aspect-square rounded-xl object-cover cursor-zoom-in border border-white"
                          />
                        ) : (
                          <span className="text-[#785a4b]">-</span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-extrabold text-[#2d1f18]">{r.tenders?.business_name}</td>
                      <td className="py-3 px-2 font-mono font-bold text-[#4a3126]">
                        <Phone className="w-3 h-3 inline mr-1" />
                        {r.whatsapp_number}
                      </td>
                      <td className="py-3 px-2">
                        <span className="font-black text-amber-700">{r.rating}★</span> — {r.comment}
                      </td>
                      <td className="py-3 px-2">
                        {r.is_visible ? (
                          <Eye className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-[#785a4b]" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: QRIS & HARGA */}
        {activeTab === 'qris' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 smooth-in">
            <div className={`p-6 rounded-[2rem] space-y-4 ${spatialGlass}`}>
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#3a2820]" />
                <h2 className="font-black text-base text-[#2d1f18]">QRIS Pembayaran Langganan Bulanan</h2>
              </div>
              <p className="text-xs text-[#6b4c3a]">
                Foto QRIS ini muncul di dashboard pemilik stand saat mereka memperpanjang langganan bulanan.
              </p>

              <label className={`flex items-center justify-center gap-2 p-4 rounded-2xl cursor-pointer text-xs ${glassPillBtn}`}>
                <Upload className="w-4 h-4" />
                {uploadingQris === 'subscription' ? 'Mengunggah QRIS Langganan...' : 'Upload Foto QRIS Pembayaran'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadQris(e, 'subscription')}
                  className="hidden"
                />
              </label>

              {globalSettings.subscription_qris_url ? (
                <div className="bg-white/95 p-3.5 rounded-3xl w-52 mx-auto shadow-xl border border-white text-center">
                  <img src={globalSettings.subscription_qris_url} alt="QRIS Langganan" className="w-full h-auto object-contain rounded-2xl" />
                  <p className="text-[10px] font-black text-emerald-700 mt-2">✓ QRIS Pembayaran Aktif</p>
                </div>
              ) : (
                <p className="text-xs text-center text-[#785a4b] py-4">Belum ada foto QRIS pembayaran.</p>
              )}

              <div>
                <label className="text-[11px] font-extrabold text-[#4a3126] block mb-1.5">Harga Langganan per Bulan (Rp)</label>
                <input
                  type="number"
                  value={globalSettings.monthly_price || 25000}
                  onChange={(e) => setGlobalSettings({ ...globalSettings, monthly_price: Number(e.target.value) })}
                  className={glassInput}
                />
              </div>
            </div>

            <div className={`p-6 rounded-[2rem] space-y-4 ${spatialGlass}`}>
              <h2 className="font-black text-base text-[#2d1f18]">QRIS Support & Footer Attribution</h2>

              <label className={`flex items-center justify-center gap-2 p-4 rounded-2xl cursor-pointer text-xs ${glassPillBtn}`}>
                <Upload className="w-4 h-4" />
                {uploadingQris === 'support' ? 'Mengunggah QRIS Support...' : 'Upload Foto QRIS Support'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadQris(e, 'support')}
                  className="hidden"
                />
              </label>

              {globalSettings.support_qris_url && (
                <div className="bg-white/95 p-3 rounded-3xl w-40 mx-auto shadow-xl border border-white text-center">
                  <img src={globalSettings.support_qris_url} alt="QRIS Support" className="w-full h-auto object-contain rounded-2xl" />
                  <p className="text-[10px] font-bold text-[#2d1f18] mt-1">QRIS Support Aktif</p>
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
                className="w-full py-3.5 bg-[#3a2820] hover:bg-[#2d1f18] text-[#fff8f0] font-extrabold rounded-2xl text-xs shadow-lg transition-all duration-300 active:scale-95"
              >
                Simpan Semua Pengaturan
              </button>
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
