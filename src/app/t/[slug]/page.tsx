'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { CINEMATIC_FRAMES, renderFramedPhoto } from '@/lib/frames';
import {
  Camera, Image as ImageIcon, Star, Send, Share2, Coins, X,
  RefreshCw, Phone, Sparkles, CheckCircle2, Heart, Palette, MessageCircle
} from 'lucide-react';

function InstagramIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

const LIQUID_THEMES: Record<string, {
  name: string;
  swatch: string;
  isDark: boolean;
  bgStyle: string;
  orbs: string[];
}> = {
  'azure-liquid': {
    name: 'Azure Ocean Blue',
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

export default function CustomerPublicPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [tender, setTender] = useState<any>(null);
  const [globalSettings, setGlobalSettings] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSupportModal, setShowSupportModal] = useState(false);

  // Pengaturan Tema Real Liquid Glass Pelanggan ('default' mengikuti pengaturan Dashboard Stand)
  const [selectedThemeKey, setSelectedThemeKey] = useState<string>('default');
  const [showThemeDrawer, setShowThemeDrawer] = useState(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [rawImageSrc, setRawImageSrc] = useState<string>('');
  const [selectedFrame, setSelectedFrame] = useState<string>('tender-default');
  const [framedDataUrl, setFramedDataUrl] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [whatsapp, setWhatsapp] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedPhotoUrl, setSubmittedPhotoUrl] = useState<string | null>(null);
  const [submittedComment, setSubmittedComment] = useState<string>('');

  useEffect(() => {
    if (!slug) return;
    const saved = localStorage.getItem(`reyyztore_guest_theme_${slug}`);
    if (saved && (saved === 'default' || LIQUID_THEMES[saved])) {
      setSelectedThemeKey(saved);
    }
    initPageData();
  }, [slug]);

  const handleSelectCustomerTheme = (key: string) => {
    setSelectedThemeKey(key);
    if (slug) {
      localStorage.setItem(`reyyztore_guest_theme_${slug}`, key);
    }
  };

  const initPageData = async () => {
    const { data: gData } = await supabase.from('global_settings').select('*').eq('id', 1).single();
    if (gData) setGlobalSettings(gData);

    const { data: tData } = await supabase
      .from('tenders')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .single();

    if (!tData) {
      setLoading(false);
      return;
    }

    setTender(tData);
    await fetchVisibleReviews(tData.id);
    setLoading(false);

    const channel = supabase
      .channel(`public-tender-${tData.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reviews', filter: `tender_id=eq.${tData.id}` },
        () => fetchVisibleReviews(tData.id)
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tenders', filter: `id=eq.${tData.id}` },
        (payload) => setTender(payload.new)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'global_settings' },
        (payload) => { if (payload.new) setGlobalSettings(payload.new); }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchVisibleReviews = async (tenderId: string) => {
    const { data } = await supabase
      .from('reviews')
      .select('*')
      .eq('tender_id', tenderId)
      .eq('is_visible', true)
      .order('created_at', { ascending: false });
    if (data) setReviews(data);
  };

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    try {
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1080 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 100);
    } catch {
      alert('Izin kamera tidak tersedia. Silakan gunakan tombol Galeri.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const switchCamera = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const tempCanvas = document.createElement('canvas');
    const size = Math.min(video.videoWidth, video.videoHeight);
    tempCanvas.width = 900;
    tempCanvas.height = 900;
    const ctx = tempCanvas.getContext('2d')!;
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;

    if (facingMode === 'user') {
      ctx.translate(900, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 900, 900);
    const dataUrl = tempCanvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setRawImageSrc(dataUrl);
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRawImageSrc(reader.result);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!rawImageSrc || !tender) {
      setFramedDataUrl('');
      return;
    }
    renderFramedPhoto(
      rawImageSrc,
      selectedFrame,
      tender.theme_config?.active_frame_url || '',
      tender.business_name
    ).then((res) => setFramedDataUrl(res));
  }, [rawImageSrc, selectedFrame, tender]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanWa = whatsapp.replace(/\D/g, '');
    if (cleanWa.length < 9) {
      alert('Masukkan nomor WhatsApp yang valid.');
      return;
    }

    setSubmitting(true);
    let uploadedUrl = '';

    try {
      const imageToUpload = framedDataUrl || rawImageSrc;
      if (imageToUpload) {
        const res = await fetch(imageToUpload);
        const blob = await res.blob();
        const fileName = `${tender.slug}/${Date.now()}-${Math.random().toString(36).substring(2, 7)}.webp`;
        const { error: upErr } = await supabase.storage.from('uploads').upload(fileName, blob, {
          contentType: blob.type || 'image/webp',
          upsert: true,
        });
        if (upErr) {
          alert('Gagal mengunggah foto: ' + upErr.message);
          setSubmitting(false);
          return;
        }
        const { data: pub } = supabase.storage.from('uploads').getPublicUrl(fileName);
        uploadedUrl = pub.publicUrl;
      }

      const cleanComment = comment.trim();
      const { error } = await supabase.from('reviews').insert({
        tender_id: tender.id,
        whatsapp_number: cleanWa,
        rating,
        comment: cleanComment,
        photo_url: uploadedUrl,
        is_visible: true,
      });

      if (!error) {
        setSubmittedPhotoUrl(uploadedUrl || null);
        setSubmittedComment(cleanComment);
        setRawImageSrc('');
        setFramedDataUrl('');
        setComment('');
        setRating(5);
        await fetchVisibleReviews(tender.id);
      } else {
        alert('Gagal mengirim ulasan: ' + error.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Share khusus ke Instagram (IG Story / Feed)
  const handleInstagramShare = async (photoUrl?: string, textComment?: string) => {
    const caption = `Momen seru di ${tender?.business_name}! "${textComment || 'Pelayanan mantap!'}" — ${window.location.href}`;

    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(caption);
      }
    } catch {}

    // 1. Jika browser HP mendukung Web Share API dengan File gambar (Android Chrome / iOS Safari)
    if (navigator.share && photoUrl) {
      try {
        const response = await fetch(photoUrl);
        const blob = await response.blob();
        const file = new File([blob], `${tender.slug}-ig-story.png`, { type: blob.type || 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${tender.business_name} - Instagram`,
            text: caption,
            files: [file],
          });
          return;
        }
      } catch {}
    }

    // 2. Fallback: Unduh foto otomatis + salin caption + arahkan ke Instagram
    if (photoUrl) {
      try {
        const response = await fetch(photoUrl);
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${tender.slug}-instagram.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      } catch {}
    }

    alert('Foto tersimpan & caption otomatis disalin! Membuka Instagram agar kamu bisa langsung tempel ke IG Story / Postingan.');
    window.open('https://www.instagram.com/', '_blank');
  };

  // Share ke WhatsApp / Umum
  const handleWhatsAppShare = async (photoUrl?: string, textComment?: string) => {
    const shareText = `Momen seru di ${tender?.business_name}! "${textComment || 'Pelayanan mantap!'}" — Cek di ${window.location.href}`;

    if (navigator.share && photoUrl) {
      try {
        const response = await fetch(photoUrl);
        const blob = await response.blob();
        const file = new File([blob], `${tender.slug}-moment.webp`, { type: 'image/webp' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: tender.business_name, text: shareText, files: [file] });
          return;
        }
      } catch {}
    }

    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank');
  };

  const maskPhone = (phone: string) => {
    if (phone.length < 7) return phone;
    return `${phone.slice(0, 4)} •••• ${phone.slice(-3)}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#040b1a] flex flex-col items-center justify-center gap-3 text-sky-200">
        <div className="w-9 h-9 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold tracking-widest uppercase">Memuat Pengalaman...</p>
      </div>
    );
  }

  if (!tender) {
    return (
      <div className="min-h-screen bg-[#040b1a] flex flex-col items-center justify-center p-6 text-center text-white">
        <p className="text-lg font-black">Halaman Tidak Ditemukan</p>
        <p className="text-xs text-sky-200/70 mt-1">QR Code tidak aktif atau alamat salah.</p>
      </div>
    );
  }

  const theme = tender.theme_config || {};
  const accentColor = theme.primary_color || '#0284c7';

  // Resolusi tema: 'default' mengikuti pengaturan dari Dashboard Stand terlebih dahulu
  const dashboardDefaultKey = theme.dashboard_theme && LIQUID_THEMES[theme.dashboard_theme]
    ? theme.dashboard_theme
    : 'azure-liquid';
  const activeKey = selectedThemeKey === 'default' ? dashboardDefaultKey : selectedThemeKey;
  const activePreset = LIQUID_THEMES[activeKey] || LIQUID_THEMES['azure-liquid'];

  // Gunakan wallpaper custom dashboard jika sedang di mode 'default' dan pemilik stand mengunggah wallpaper
  const activeCustomWallpaper = selectedThemeKey === 'default' ? theme.dashboard_bg_url : '';
  const isLightMode = !activeCustomWallpaper && !activePreset.isDark;

  // Real Liquid Glass Adaptive Classes (konsisten dengan Dashboard & Admin)
  const liquidCard = isLightMode
    ? 'liquid-glass-light text-slate-900'
    : 'liquid-glass-dark text-white';
  const liquidInner = isLightMode
    ? 'bg-white/60 hover:bg-white/85 border border-white/85 text-slate-900 shadow-[inset_0_1px_1px_rgba(255,255,255,1)] transition-all duration-300'
    : 'bg-white/[0.08] hover:bg-white/[0.15] border border-white/25 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] transition-all duration-300';
  const liquidInput = isLightMode
    ? 'w-full rounded-2xl bg-white/70 focus:bg-white/95 border border-white/90 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40 shadow-[inset_0_1px_1px_rgba(255,255,255,1)] transition-all duration-300'
    : 'w-full rounded-2xl bg-white/[0.09] focus:bg-white/[0.15] border border-white/25 text-sm text-white placeholder:text-sky-100/55 focus:outline-none focus:ring-2 focus:ring-sky-400/50 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)] transition-all duration-300';
  const subtleText = isLightMode ? 'text-slate-600' : 'text-sky-100/80';

  return (
    <div
      className={`min-h-screen relative overflow-hidden pb-24 transition-colors duration-500 selection:bg-sky-500 selection:text-white ${
        isLightMode ? 'text-slate-900' : 'text-white'
      }`}
    >
      <style jsx global>{`
        @keyframes smoothFloat {
          from { opacity: 0; transform: translateY(16px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes liquidDrift {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(22px, -16px, 0) scale(1.06); }
        }
        .smooth-in {
          animation: smoothFloat 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .liquid-orb {
          animation: liquidDrift 14s ease-in-out infinite;
        }
        .liquid-glass-dark {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.15) 0%, rgba(255, 255, 255, 0.04) 100%);
          backdrop-filter: blur(28px) saturate(190%);
          -webkit-backdrop-filter: blur(28px) saturate(190%);
          border: 1px solid rgba(255, 255, 255, 0.28);
          box-shadow:
            0 20px 50px rgba(2, 8, 23, 0.45),
            inset 0 1px 1.5px rgba(255, 255, 255, 0.48),
            inset 0 -1px 1px rgba(255, 255, 255, 0.08);
          transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .liquid-glass-light {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.4) 100%);
          backdrop-filter: blur(28px) saturate(190%);
          -webkit-backdrop-filter: blur(28px) saturate(190%);
          border: 1px solid rgba(255, 255, 255, 0.88);
          box-shadow:
            0 18px 42px rgba(14, 116, 144, 0.15),
            inset 0 1.5px 1.5px rgba(255, 255, 255, 1),
            inset 0 -1px 1px rgba(255, 255, 255, 0.45);
          transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }
      `}</style>

      {/* HD Real Liquid Glass Backdrop (Sama persis dengan Dashboard & Admin) */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        {activeCustomWallpaper ? (
          <>
            <div
              className="absolute inset-0 bg-cover bg-center scale-105"
              style={{ backgroundImage: `url(${activeCustomWallpaper})` }}
            />
            <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]" />
          </>
        ) : (
          <div className="absolute inset-0 transition-all duration-700" style={{ background: activePreset.bgStyle }} />
        )}
        <div className={`liquid-orb absolute -top-24 -left-24 w-[26rem] h-[26rem] rounded-full blur-3xl ${activePreset.orbs[0]}`} />
        <div
          className={`liquid-orb absolute top-1/3 -right-24 w-[30rem] h-[30rem] rounded-full blur-3xl ${activePreset.orbs[1]}`}
          style={{ animationDelay: '-5s' }}
        />
        <div
          className={`liquid-orb absolute -bottom-28 left-1/4 w-[24rem] h-[24rem] rounded-full blur-3xl ${activePreset.orbs[2]}`}
          style={{ animationDelay: '-9s' }}
        />
      </div>

      {/* POJOK KIRI ATAS: FLOATING LIQUID GOLD SUPPORT PILL */}
      <button
        onClick={() => setShowSupportModal(true)}
        title="Support Sistem Ini Seikhlasmu"
        className="fixed top-4 left-4 z-40 group flex items-center gap-2 pl-2.5 pr-3.5 py-2 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-extrabold text-xs border border-white/75 shadow-[0_10px_28px_rgba(245,158,11,0.42),inset_0_1px_1px_rgba(255,255,255,0.85)] hover:scale-105 active:scale-95 transition-all duration-300"
      >
        <span className="w-6 h-6 rounded-full bg-slate-950/15 flex items-center justify-center">
          <Coins className="w-3.5 h-3.5 text-slate-950" />
        </span>
        <span>Support</span>
      </button>

      {/* POJOK KANAN ATAS: TOMBOL PENGATURAN TEMA REAL GLASS PELANGGAN */}
      <button
        onClick={() => setShowThemeDrawer(!showThemeDrawer)}
        title="Ganti Tema Liquid Glass"
        className={`fixed top-4 right-4 z-40 flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-extrabold backdrop-blur-2xl border shadow-xl hover:scale-105 active:scale-95 transition-all duration-300 ${
          isLightMode
            ? 'bg-white/75 border-white text-slate-900 shadow-sky-900/10'
            : 'bg-white/[0.14] border-white/35 text-white shadow-black/30'
        }`}
      >
        <Palette className="w-3.5 h-3.5 text-sky-400" />
        <span>Tema</span>
      </button>

      {/* POPOVER PILIHAN TEMA REAL LIQUID GLASS */}
      {showThemeDrawer && (
        <div className="fixed top-16 right-4 z-40 w-72 smooth-in">
          <div className={`rounded-3xl p-4 space-y-3 ${liquidCard}`}>
            <div className="flex items-center justify-between">
              <p className="text-xs font-black flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" /> Tema Real Liquid Glass
              </p>
              <button
                type="button"
                onClick={() => setShowThemeDrawer(false)}
                className="p-1 rounded-full hover:bg-white/15"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {/* Pilihan Pertama: Tema Default dari Dashboard */}
              <button
                type="button"
                onClick={() => {
                  handleSelectCustomerTheme('default');
                  setShowThemeDrawer(false);
                }}
                className={`w-full p-2.5 rounded-2xl text-left border flex items-center gap-2.5 transition-all ${
                  selectedThemeKey === 'default'
                    ? 'border-sky-400 bg-sky-500/25 font-black shadow-md'
                    : liquidInner
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full shrink-0 border border-white/80"
                  style={{
                    background: LIQUID_THEMES[dashboardDefaultKey]?.swatch || 'linear-gradient(135deg, #0ea5e9, #1d4ed8)',
                  }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-extrabold truncate">Default Stand (Dashboard)</p>
                  <p className={`text-[9px] truncate ${subtleText}`}>
                    {LIQUID_THEMES[dashboardDefaultKey]?.name || 'Azure Ocean Blue'}
                  </p>
                </div>
              </button>

              {/* Pilihan Tema Real Liquid Glass Lainnya */}
              {Object.entries(LIQUID_THEMES).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    handleSelectCustomerTheme(key);
                    setShowThemeDrawer(false);
                  }}
                  className={`w-full p-2.5 rounded-2xl text-left border flex items-center gap-2.5 transition-all ${
                    selectedThemeKey === key
                      ? 'border-sky-400 bg-sky-500/25 font-black shadow-md'
                      : liquidInner
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full shrink-0 border border-white/80"
                    style={{ background: item.swatch }}
                  />
                  <span className="text-[11px] font-extrabold truncate">{item.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL QRIS SUPPORT */}
      {showSupportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xl flex items-center justify-center p-4 smooth-in">
          <div className="liquid-glass-dark rounded-[2rem] max-w-sm w-full p-6 text-center relative text-white">
            <button
              onClick={() => setShowSupportModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-amber-500/30">
              <Heart className="w-7 h-7 fill-slate-950" />
            </div>
            <h3 className="text-lg font-extrabold text-white">
              {globalSettings?.support_title || 'Support Sistem Ini Seikhlasmu'}
            </h3>
            <p className="text-xs text-sky-100/75 mt-1 mb-5">
              Terima kasih sudah mendukung pengembangan teknologi lokal kami
            </p>
            {globalSettings?.support_qris_url ? (
              <div className="bg-white p-3.5 rounded-3xl inline-block mx-auto mb-5 shadow-2xl border-2 border-white">
                <img
                  src={globalSettings.support_qris_url}
                  alt="QRIS Support"
                  className="w-56 h-auto rounded-2xl"
                />
              </div>
            ) : (
              <div className="p-6 bg-white/10 border border-white/20 rounded-2xl text-xs text-sky-100/75 mb-5">
                QRIS belum diunggah oleh Admin.
              </div>
            )}
            {globalSettings?.support_qris_url && (
              <a
                href={globalSettings.support_qris_url}
                download="QRIS-Support-Reyyztore.png"
                target="_blank"
                rel="noreferrer"
                className="block w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-extrabold text-xs shadow-lg shadow-amber-500/25 transition hover:brightness-105"
              >
                Simpan Gambar QRIS
              </a>
            )}
          </div>
        </div>
      )}

      {/* KONTEN UTAMA */}
      <div className="max-w-md mx-auto px-4 pt-16 space-y-6 relative z-10">
        {/* Header Stand dengan Bingkai Logo Proporsional */}
        <div className="text-center space-y-3 smooth-in">
          {theme.logo_url && (
            <div className="relative inline-block">
              <div
                style={{ backgroundColor: accentColor }}
                className="absolute -inset-1.5 rounded-3xl blur-lg opacity-55"
              />
              <div className="relative w-20 h-20 aspect-square rounded-3xl bg-white/95 border-2 border-white p-2 shadow-2xl flex items-center justify-center overflow-hidden mx-auto">
                <img
                  src={theme.logo_url}
                  alt={tender.business_name}
                  className="w-full h-full object-contain rounded-2xl"
                />
              </div>
            </div>
          )}
          <div>
            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-extrabold tracking-wide uppercase backdrop-blur-2xl border ${
                isLightMode
                  ? 'bg-white/75 border-white text-sky-800 shadow-sm'
                  : 'bg-white/12 border-white/25 text-sky-100 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35)]'
              }`}
            >
              <Sparkles className="w-3 h-3 text-sky-400" /> {tender.business_name}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
            {theme.header_title}
          </h1>
          <p className={`text-xs sm:text-sm max-w-xs mx-auto leading-relaxed font-medium ${subtleText}`}>
            {theme.header_subtitle}
          </p>
        </div>

        {/* Kartu Sukses + Share Khusus ke Instagram & WhatsApp */}
        {submittedPhotoUrl !== null && (
          <div className={`rounded-[2rem] p-5 text-center space-y-3.5 smooth-in ${liquidCard}`}>
            <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-black">Momen & Ulasan Terkirim!</p>
              <p className={`text-[11px] ${subtleText}`}>Langsung bagikan fotomu ke Instagram Story atau WhatsApp</p>
            </div>
            {submittedPhotoUrl && (
              <img
                src={submittedPhotoUrl}
                alt="Hasil Foto"
                className="w-44 h-44 aspect-square object-cover rounded-2xl mx-auto border-2 border-white/70 shadow-xl"
              />
            )}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleInstagramShare(submittedPhotoUrl || undefined, submittedComment)}
                className="py-3.5 px-3 rounded-2xl bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 border border-white/40 font-extrabold text-xs text-white flex items-center justify-center gap-1.5 shadow-[0_10px_25px_rgba(236,72,153,0.4),inset_0_1px_1px_rgba(255,255,255,0.6)] active:scale-95 transition-all duration-300"
              >
                <InstagramIcon className="w-4 h-4" /> Share ke IG
              </button>
              <button
                type="button"
                onClick={() => handleWhatsAppShare(submittedPhotoUrl || undefined, submittedComment)}
                className="py-3.5 px-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 border border-white/40 font-extrabold text-xs text-white flex items-center justify-center gap-1.5 shadow-[0_10px_25px_rgba(16,185,129,0.35),inset_0_1px_1px_rgba(255,255,255,0.6)] active:scale-95 transition-all duration-300"
              >
                <MessageCircle className="w-4 h-4" /> Share ke WA
              </button>
            </div>
          </div>
        )}

        {/* REAL LIQUID GLASS CARD FORM KAMERA & 10 BINGKAI */}
        <form
          onSubmit={handleSubmitReview}
          className={`p-5 rounded-[2rem] space-y-4 smooth-in ${liquidCard}`}
        >
          <div>
            {cameraOpen ? (
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-square shadow-inner border border-white/30">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                />
                <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={switchCamera}
                    className="w-11 h-11 rounded-full bg-slate-950/60 backdrop-blur-xl border border-white/30 flex items-center justify-center text-white"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="w-16 h-16 rounded-full bg-white p-1 shadow-2xl active:scale-90 transition"
                  >
                    <div
                      style={{ backgroundColor: accentColor }}
                      className="w-full h-full rounded-full flex items-center justify-center"
                    >
                      <Camera className="w-6 h-6 text-white" />
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="w-11 h-11 rounded-full bg-rose-600/85 backdrop-blur-xl flex items-center justify-center text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : framedDataUrl ? (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden aspect-square bg-black shadow-xl border border-white/40">
                  <img src={framedDataUrl} alt="Preview Bingkai" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setRawImageSrc('');
                      setFramedDataUrl('');
                    }}
                    className="absolute top-3 right-3 px-3 py-1.5 rounded-full bg-slate-950/75 backdrop-blur-xl border border-white/25 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Ulangi
                  </button>
                </div>

                {/* 10 PILIHAN BINGKAI INTERAKTIF & SINEMATIS */}
                <div>
                  <p className={`text-[11px] font-extrabold uppercase tracking-wider mb-2 ${isLightMode ? 'text-sky-700' : 'text-sky-300'}`}>
                    Pilih Bingkai Sinematis (10 Gaya):
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1.5 no-scrollbar">
                    {CINEMATIC_FRAMES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFrame(f.id)}
                        className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-extrabold border backdrop-blur-2xl transition-all duration-300 flex items-center gap-1.5 ${
                          selectedFrame === f.id
                            ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-white/60 shadow-lg scale-[1.03]'
                            : liquidInner
                        }`}
                      >
                        <span>{f.badge}</span>
                        <span>{f.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => startCamera()}
                  className={`py-5 px-3 rounded-2xl backdrop-blur-2xl flex flex-col items-center justify-center gap-2 text-xs font-extrabold transition-all duration-300 group ${liquidInner}`}
                >
                  <div
                    style={{ backgroundColor: `${accentColor}30` }}
                    className="w-11 h-11 rounded-2xl border border-white/30 flex items-center justify-center group-hover:scale-110 transition-transform duration-300"
                  >
                    <Camera className="w-5 h-5 text-sky-400" />
                  </div>
                  <span>Kamera Langsung</span>
                </button>
                <label
                  className={`py-5 px-3 rounded-2xl backdrop-blur-2xl flex flex-col items-center justify-center gap-2 text-xs font-extrabold cursor-pointer transition-all duration-300 group ${liquidInner}`}
                >
                  <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-white/30 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                    <ImageIcon className="w-5 h-5 text-cyan-400" />
                  </div>
                  <span>Pilih Galeri</span>
                  <input type="file" accept="image/*" onChange={handleGalleryUpload} className="hidden" />
                </label>
              </div>
            )}
          </div>

          {/* Rating Bintang Interaktif */}
          <div className={`rounded-2xl py-2.5 px-4 flex items-center justify-between backdrop-blur-2xl ${liquidInner}`}>
            <span className={`text-xs font-bold ${subtleText}`}>Beri Rating</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  className="p-0.5 transition transform hover:scale-125 active:scale-95"
                >
                  <Star
                    className={`w-7 h-7 transition ${
                      num <= rating
                        ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.65)]'
                        : isLightMode
                        ? 'text-slate-300'
                        : 'text-white/25'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Input Nomor WhatsApp */}
          <div className="relative">
            <Phone className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subtleText}`} />
            <input
              type="tel"
              inputMode="numeric"
              required
              placeholder="Nomor WhatsApp (08xxxxxxxxxx)"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ''))}
              className={`${liquidInput} pl-11 pr-4 py-3.5`}
            />
          </div>

          {/* Input Ulasan */}
          <textarea
            rows={3}
            required
            placeholder="Ceritakan pengalaman seru atau ulasanmu di sini..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className={`${liquidInput} p-4`}
          />

          <button
            type="submit"
            disabled={submitting}
            style={{
              background: `linear-gradient(135deg, ${accentColor}, #1d4ed8)`,
            }}
            className="w-full py-4 rounded-2xl font-extrabold text-sm text-white border border-white/40 flex items-center justify-center gap-2 shadow-[0_12px_30px_rgba(2,132,199,0.45),inset_0_1px_1px_rgba(255,255,255,0.6)] transition-all duration-300 hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Memposting Momen...' : 'Kirim Ulasan & Foto'}
          </button>
        </form>

        {/* LIVE SOCIAL WALL FEED */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black tracking-wide flex items-center gap-2">
              <span>Live Wall Pelanggan</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${liquidInner}`}>
                {reviews.length}
              </span>
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-extrabold text-emerald-400 uppercase tracking-wider backdrop-blur-xl">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" /> Real-Time
            </span>
          </div>

          {reviews.length === 0 ? (
            <div className={`p-10 rounded-[2rem] text-center space-y-1 ${liquidCard}`}>
              <p className="text-sm font-extrabold">Belum ada postingan</p>
              <p className={`text-xs ${subtleText}`}>Jadilah yang pertama muncul di dinding live ini!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`rounded-[2rem] overflow-hidden smooth-in ${liquidCard}`}
                >
                  {rev.photo_url && (
                    <div className="p-2.5 pb-0">
                      <img
                        src={rev.photo_url}
                        alt="Momen Pelanggan"
                        className="w-full aspect-square object-cover rounded-[1.5rem] border border-white/35 shadow-md"
                      />
                    </div>
                  )}

                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          style={{ backgroundColor: `${accentColor}35` }}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black border border-white/35"
                        >
                          {rev.whatsapp_number.slice(-2)}
                        </div>
                        <div>
                          <p className="text-xs font-extrabold font-mono">
                            {maskPhone(rev.whatsapp_number)}
                          </p>
                          <p className={`text-[10px] font-semibold ${subtleText}`}>
                            {new Date(rev.created_at).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>

                      <div className={`flex items-center gap-0.5 px-2.5 py-1 rounded-full ${liquidInner}`}>
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="w-3 h-3 text-amber-400 fill-amber-400" />
                        ))}
                      </div>
                    </div>

                    <p className="text-sm font-medium leading-relaxed">{rev.comment}</p>

                    {/* Tombol Share Khusus Instagram & WhatsApp */}
                    <div className="pt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleInstagramShare(rev.photo_url, rev.comment)}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 border border-white/35 px-3.5 py-2 rounded-xl shadow-md hover:brightness-110 transition-all duration-300 active:scale-95"
                      >
                        <InstagramIcon className="w-3.5 h-3.5" /> Share IG
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWhatsAppShare(rev.photo_url, rev.comment)}
                        className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2 rounded-xl transition-all duration-300 active:scale-95 ${liquidInner}`}
                      >
                        <Share2 className="w-3.5 h-3.5 text-sky-400" /> Share WA
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BAWAH TENGAH: FLOATING LIQUID WATERMARK REYYZTORE */}
      <footer className="fixed bottom-3 inset-x-0 flex justify-center pointer-events-none z-30">
        <a
          href={globalSettings?.watermark_url || 'https://wa.me/6283830108419'}
          target="_blank"
          rel="noreferrer"
          className="pointer-events-auto px-4 py-1.5 rounded-full bg-slate-950/75 backdrop-blur-2xl border border-white/25 text-[11px] font-bold text-sky-100 hover:text-white hover:border-white/45 shadow-[0_8px_24px_rgba(2,8,23,0.45),inset_0_1px_1px_rgba(255,255,255,0.3)] transition-all duration-300"
        >
          {globalSettings?.watermark_text || 'layout by reyyztore'}
        </a>
      </footer>
    </div>
  );
}
