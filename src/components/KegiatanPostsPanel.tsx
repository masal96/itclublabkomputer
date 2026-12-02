import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Pin,
  PinOff,
  Heart,
  ExternalLink,
  Upload,
  Image as ImageIcon,
  Link as LinkIcon,
  X,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Share2,
  Check,
  Newspaper,
  RefreshCw,
} from 'lucide-react';
import { ActivityPost, ActivityPostCategory, AdminUser } from '../types';
import { compressImageFile } from '../utils/imageCompression';
import workshopSeedImg from '../assets/images/itclub_coding_workshop_1796086860619.jpg';
import roboticsSeedImg from '../assets/images/itclub_robotics_showcase_1796086860674.jpg';

const LIKED_POSTS_STORAGE_KEY = 'itclub_liked_activity_posts';

const POST_CATEGORIES: ActivityPostCategory[] = [
  'Dokumentasi Kegiatan',
  'Informasi IT Club',
  'Prestasi & Lomba',
  'Pengumuman',
  'Tips & Tutorial',
];

function resolvePostImage(imageUrl?: string): string | null {
  if (!imageUrl) return null;
  if (imageUrl === 'seed:workshop') return workshopSeedImg;
  if (imageUrl === 'seed:robotics') return roboticsSeedImg;
  return imageUrl;
}

function formatPostDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatFirestoreSaveError(err: unknown): string {
  let raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') {
      raw = parsed.error;
    }
  } catch {
    // plain message
  }
  const lower = raw.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Akses ditolak oleh aturan keamanan Cloud Firestore. Pastikan semua kolom valid dan foto tidak melebihi batas.';
  }
  if (lower.includes('too large') || lower.includes('ukuran foto') || lower.includes('maximum') || lower.includes('1048576')) {
    return 'Ukuran foto terlalu besar untuk Cloud Firestore (maks. 1 MB). Coba pilih foto dengan ukuran lebih kecil.';
  }
  if (lower.includes('timeout') || lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'Koneksi ke server Cloud Firestore terputus atau timeout. Periksa jaringan internet Anda lalu klik Terbitkan lagi.';
  }
  return raw
    ? `Gagal menyimpan ke Cloud Firestore: ${raw}`
    : 'Gagal menyimpan postingan ke Cloud Firestore. Periksa koneksi internet Anda lalu coba lagi.';
}

interface KegiatanPostsPanelProps {
  admin?: AdminUser;
  posts: ActivityPost[];
  onSavePost: (post: ActivityPost) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
  isLoading?: boolean;
  onToast?: (message: string) => void;
  openComposerSignal?: number;
  compact?: boolean;
  maxItems?: number;
  onViewAll?: () => void;
}

export const KegiatanPostsPanel: React.FC<KegiatanPostsPanelProps> = ({
  admin,
  posts,
  onSavePost,
  onDeletePost,
  onRefresh,
  isLoading = false,
  onToast,
  openComposerSignal = 0,
  compact = false,
  maxItems,
  onViewAll,
}) => {
  const isTeacher = !!admin?.isAuthenticated;
  const [localToast, setLocalToast] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    if (!onRefresh || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
      notify('Postingan berhasil disinkronkan dari Cloud Firestore.');
    } catch {
      notify('Gagal menyinkronkan postingan dari server. Periksa koneksi internet Anda.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const notify = (msg: string) => {
    if (onToast) {
      onToast(msg);
    } else {
      setLocalToast(msg);
      setTimeout(() => setLocalToast(null), 4500);
    }
  };

  const [selectedCategory, setSelectedCategory] = useState<'Semua' | ActivityPostCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [likedIds, setLikedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(LIKED_POSTS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Reading Detail Modal
  const [viewingPost, setViewingPost] = useState<ActivityPost | null>(null);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);

  // Composer Modal (Add / Edit)
  const [showComposerModal, setShowComposerModal] = useState(false);
  const [editingPost, setEditingPost] = useState<ActivityPost | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<ActivityPostCategory>('Dokumentasi Kegiatan');
  const [formContent, setFormContent] = useState('');
  const [formImageMode, setFormImageMode] = useState<'upload' | 'url'>('upload');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formAttachmentUrl, setFormAttachmentUrl] = useState('');
  const [formAttachmentLabel, setFormAttachmentLabel] = useState('');
  const [formTagsInput, setFormTagsInput] = useState('');
  const [formPinned, setFormPinned] = useState(false);
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const [isSavingPost, setIsSavingPost] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete Confirmation Modal
  const [deletingPost, setDeletingPost] = useState<ActivityPost | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openNewComposer = () => {
    setEditingPost(null);
    setFormTitle('');
    setFormCategory('Dokumentasi Kegiatan');
    setFormContent('');
    setFormImageMode('upload');
    setFormImageUrl('');
    setFormAttachmentUrl('');
    setFormAttachmentLabel('');
    setFormTagsInput('');
    setFormPinned(false);
    setFormError(null);
    setShowComposerModal(true);
  };

  useEffect(() => {
    if (openComposerSignal > 0 && isTeacher) {
      openNewComposer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openComposerSignal]);

  const openEditComposer = (post: ActivityPost) => {
    setEditingPost(post);
    setFormTitle(post.title);
    setFormCategory(post.category);
    setFormContent(post.content);
    const isExternalUrl = Boolean(post.imageUrl && /^https?:\/\//i.test(post.imageUrl));
    setFormImageMode(isExternalUrl ? 'url' : 'upload');
    setFormImageUrl(post.imageUrl || '');
    setFormAttachmentUrl(post.attachmentUrl || '');
    setFormAttachmentLabel(post.attachmentLabel || '');
    setFormTagsInput((post.tags || []).join(', '));
    setFormPinned(Boolean(post.pinned));
    setFormError(null);
    setShowComposerModal(true);
  };

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (selectedCategory !== 'Semua' && post.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const inTitle = post.title.toLowerCase().includes(q);
      const inContent = post.content.toLowerCase().includes(q);
      const inAuthor = post.authorName.toLowerCase().includes(q);
      const inTags = (post.tags || []).some((t) => t.toLowerCase().includes(q));
      return inTitle || inContent || inAuthor || inTags;
    });
  }, [posts, selectedCategory, searchQuery]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setIsCompressingImage(true);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1024,
        maxDataUrlLength: 420_000,
      });
      setFormImageUrl(compressed);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal memproses foto. Gunakan gambar JPG/PNG/WebP.'
      );
    } finally {
      setIsCompressingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    const cleanContent = formContent.trim();
    const cleanAttachUrl = formAttachmentUrl.trim();
    const cleanAttachLabel = formAttachmentLabel.trim();

    if (cleanTitle.length < 3) {
      setFormError('Judul postingan minimal 3 karakter.');
      return;
    }
    if (cleanContent.length < 10) {
      setFormError('Isi postingan minimal 10 karakter agar informatif.');
      return;
    }
    if (cleanAttachUrl && !/^https?:\/\//i.test(cleanAttachUrl)) {
      setFormError('Tautan lampiran harus diawali dengan https:// atau http://');
      return;
    }

    const parsedTags = formTagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);

    const payload: ActivityPost = {
      id: editingPost ? editingPost.id : `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      category: formCategory,
      content: cleanContent,
      imageUrl: formImageUrl.trim() || undefined,
      attachmentUrl: cleanAttachUrl || undefined,
      attachmentLabel: cleanAttachUrl ? cleanAttachLabel || 'Buka Tautan Terkait' : undefined,
      tags: parsedTags.length > 0 ? parsedTags : undefined,
      pinned: formPinned,
      likesCount: editingPost?.likesCount ?? 0,
      authorName: (editingPost?.authorName || admin?.name || 'Pembina IT Club').trim() || 'Pembina IT Club',
      createdAt: editingPost?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setIsSavingPost(true);
    setFormError(null);
    try {
      await onSavePost(payload);
      setShowComposerModal(false);
      if (viewingPost?.id === payload.id) {
        setViewingPost(payload);
      }
      notify(
        editingPost
          ? `Postingan "${payload.title}" berhasil diperbarui di Cloud Firestore & tampil untuk publik.`
          : `Postingan baru "${payload.title}" berhasil disimpan ke Cloud Firestore & langsung tampil untuk publik.`
      );
    } catch (err) {
      setFormError(formatFirestoreSaveError(err));
    } finally {
      setIsSavingPost(false);
    }
  };

  const handleTogglePin = async (post: ActivityPost) => {
    const updated: ActivityPost = {
      ...post,
      pinned: !post.pinned,
      updatedAt: new Date().toISOString(),
    };
    try {
      await onSavePost(updated);
      if (viewingPost?.id === post.id) {
        setViewingPost(updated);
      }
      notify(
        updated.pinned
          ? `Postingan "${post.title}" disematkan di bagian atas.`
          : `Sematkan dilepas dari "${post.title}".`
      );
    } catch {
      notify('Gagal mengubah status sematkan postingan.');
    }
  };

  const handleToggleLike = async (post: ActivityPost) => {
    const alreadyLiked = likedIds.includes(post.id);
    const nextLiked = alreadyLiked
      ? likedIds.filter((id) => id !== post.id)
      : [...likedIds, post.id];
    setLikedIds(nextLiked);
    try {
      localStorage.setItem(LIKED_POSTS_STORAGE_KEY, JSON.stringify(nextLiked));
    } catch {}

    const nextCount = Math.max(0, (post.likesCount || 0) + (alreadyLiked ? -1 : 1));
    const updated: ActivityPost = {
      ...post,
      likesCount: nextCount,
    };
    if (viewingPost?.id === post.id) {
      setViewingPost(updated);
    }
    try {
      await onSavePost(updated);
    } catch {
      // Keep local feedback quietly if offline
    }
  };

  const handleCopyShareText = async (post: ActivityPost) => {
    const shareSummary = `${post.title} — ${post.category} IT Club Lab Komputer\n\n${post.content.slice(0, 200)}${
      post.content.length > 200 ? '...' : ''
    }\n${window.location.href}`;
    try {
      await navigator.clipboard.writeText(shareSummary);
      setCopiedPostId(post.id);
      setTimeout(() => setCopiedPostId(null), 2200);
    } catch {}
  };

  const handleConfirmDelete = async () => {
    if (!deletingPost) return;
    setIsDeleting(true);
    try {
      await onDeletePost(deletingPost.id);
      if (viewingPost?.id === deletingPost.id) {
        setViewingPost(null);
      }
      notify(`Postingan "${deletingPost.title}" berhasil dihapus.`);
      setDeletingPost(null);
    } catch {
      notify('Gagal menghapus postingan dari server.');
    } finally {
      setIsDeleting(false);
    }
  };

  const previewResolved = resolvePostImage(formImageUrl);
  const displayedPosts = maxItems ? filteredPosts.slice(0, maxItems) : filteredPosts;
  const hasMorePosts = Boolean(maxItems && filteredPosts.length > maxItems);

  return (
    <div className="space-y-6">
      {localToast && (
        <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-3 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{localToast}</span>
        </div>
      )}

      {/* Filter Controls & Search Bar (hidden in compact home preview mode) */}
      {!compact && (
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('Semua')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'Semua'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Semua ({posts.length})
          </button>
          {POST_CATEGORIES.map((cat) => {
            const count = posts.filter((p) => p.category === cat).length;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {cat} {count > 0 ? `(${count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari postingan atau topik..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              title="Muat ulang postingan terbaru dari Cloud Firestore"
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-cyan-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? 'Menyinkronkan...' : 'Sinkronkan'}</span>
            </button>
          )}

          {isTeacher && (
            <button
              type="button"
              onClick={openNewComposer}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Postingan</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Feed Grid */}
      {isLoading && posts.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((skeletonIdx) => (
            <div
              key={skeletonIdx}
              className="rounded-2xl bg-[#0b1120] border border-slate-800 overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-slate-900" />
              <div className="p-6 space-y-3">
                <div className="h-3 w-32 bg-slate-800 rounded" />
                <div className="h-5 w-4/5 bg-slate-800 rounded" />
                <div className="h-3 w-full bg-slate-800/80 rounded" />
                <div className="h-3 w-2/3 bg-slate-800/80 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="text-center py-16 bg-[#0b1120] border border-slate-800 rounded-2xl px-6">
          <Newspaper className="w-11 h-11 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-200">
            {posts.length === 0
              ? 'Belum Ada Postingan Kegiatan'
              : 'Tidak Ada Postingan yang Cocok'}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
            {posts.length === 0
              ? 'Pembina atau pengurus IT Club dapat mengunggah foto dokumentasi kegiatan, pengumuman, prestasi lomba, atau informasi lab di sini.'
              : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
          </p>
          {isTeacher && (
            <button
              type="button"
              onClick={openNewComposer}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Unggah Postingan Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedPosts.map((post, idx) => {
            const imgSrc = resolvePostImage(post.imageUrl);
            const hasWorkingImage = Boolean(imgSrc && !failedImages[post.id]);
            const isLiked = likedIds.includes(post.id);
            const isFeaturedWide =
              idx === 0 &&
              post.pinned &&
              (displayedPosts.length === 2 || displayedPosts.length >= 4);

            return (
              <article
                key={post.id}
                className={`group rounded-2xl bg-[#0b1120] border border-slate-800 hover:border-cyan-500/40 overflow-hidden flex flex-col justify-between transition-colors ${
                  isFeaturedWide ? 'md:col-span-2 lg:col-span-2' : ''
                }`}
              >
                <div>
                  {/* Optional 16:9 Editorial Media */}
                  {hasWorkingImage && imgSrc && (
                    <button
                      type="button"
                      onClick={() => setViewingPost(post)}
                      className="block w-full aspect-video bg-slate-900 overflow-hidden relative text-left"
                    >
                      <img
                        src={imgSrc}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [post.id]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent pointer-events-none" />
                    </button>
                  )}

                  <div className="p-6">
                    {/* Unboxed Editorial Metadata Row */}
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
                        {post.pinned && (
                          <>
                            <span className="text-amber-400 font-semibold">Disematkan</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="text-cyan-400 font-semibold">{post.category}</span>
                        <span aria-hidden="true">·</span>
                        <time className="tabular-nums">{formatPostDate(post.createdAt)}</time>
                      </div>

                      {isTeacher && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTogglePin(post)}
                            title={post.pinned ? 'Lepas Sematan' : 'Sematkan di Atas'}
                            className={`p-1.5 rounded-lg transition-colors ${
                              post.pinned
                                ? 'text-amber-400 hover:bg-amber-950/50'
                                : 'text-slate-400 hover:text-amber-300 hover:bg-slate-800'
                            }`}
                          >
                            {post.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditComposer(post)}
                            title="Edit Postingan"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPost(post)}
                            title="Hapus Postingan"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Title */}
                    <button
                      type="button"
                      onClick={() => setViewingPost(post)}
                      className="text-left block w-full"
                    >
                      <h3 className="text-lg font-bold text-white leading-snug group-hover:text-cyan-300 transition-colors text-balance">
                        {post.title}
                      </h3>
                    </button>

                    {/* Excerpt */}
                    <p className="text-sm text-slate-400 leading-relaxed mt-2.5 line-clamp-3 whitespace-pre-line">
                      {post.content}
                    </p>

                    {/* Clean Unboxed Tags */}
                    {post.tags && post.tags.length > 0 && (
                      <div className="mt-3 flex items-center gap-2 flex-wrap text-xs text-slate-500">
                        {post.tags.map((tag, tagIdx) => (
                          <React.Fragment key={`${post.id}-${tag}`}>
                            {tagIdx > 0 && <span aria-hidden="true">/</span>}
                            <span>#{tag}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-6 py-3.5 border-t border-slate-800/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs text-slate-400 min-w-0">
                    <span className="truncate">{post.authorName}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post)}
                      aria-label={`Suka postingan ${post.title}`}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums ${
                        isLiked
                          ? 'text-rose-400 bg-rose-950/50'
                          : 'text-slate-400 hover:text-rose-300 hover:bg-slate-800'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-400' : ''}`} />
                      <span>{post.likesCount || 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewingPost(post)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:bg-slate-800/80 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Baca</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {hasMorePosts && onViewAll && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={onViewAll}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-cyan-300 transition-colors"
            >
              Lihat Semua Postingan ({filteredPosts.length})
            </button>
          </div>
        )}
        </>
      )}

      {/* ======================================================== */}
      {/* MODAL DETAIL POSTINGAN (BACA SELENGKAPNYA)               */}
      {/* ======================================================== */}
      {viewingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-slate-100">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
                <span className="text-cyan-400 font-semibold whitespace-nowrap">
                  {viewingPost.category}
                </span>
                <span aria-hidden="true">·</span>
                <time className="tabular-nums truncate">{formatPostDate(viewingPost.createdAt)}</time>
              </div>
              <button
                type="button"
                onClick={() => setViewingPost(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {(() => {
                const detailImg = resolvePostImage(viewingPost.imageUrl);
                if (!detailImg || failedImages[viewingPost.id]) return null;
                return (
                  <div className="w-full aspect-video bg-slate-950 overflow-hidden">
                    <img
                      src={detailImg}
                      alt={viewingPost.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [viewingPost.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  </div>
                );
              })()}

              <div className="p-6 space-y-5">
                <div>
                  {viewingPost.pinned && (
                    <div className="text-xs font-semibold text-amber-400 mb-1.5">
                      Postingan Disematkan
                    </div>
                  )}
                  <h3 className="text-2xl font-bold text-white leading-tight text-balance">
                    {viewingPost.title}
                  </h3>
                  <div className="mt-2 text-xs text-slate-400">
                    Dipublikasikan oleh <strong className="text-slate-200">{viewingPost.authorName}</strong>
                  </div>
                </div>

                <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {viewingPost.content}
                </div>

                {viewingPost.attachmentUrl && (
                  <div className="pt-2">
                    <a
                      href={viewingPost.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>{viewingPost.attachmentLabel || 'Buka Tautan Terkait'}</span>
                    </a>
                  </div>
                )}

                {viewingPost.tags && viewingPost.tags.length > 0 && (
                  <div className="pt-3 border-t border-slate-800 flex items-center gap-2 flex-wrap text-xs text-slate-400">
                    {viewingPost.tags.map((tag, i) => (
                      <React.Fragment key={`detail-tag-${tag}`}>
                        {i > 0 && <span aria-hidden="true">/</span>}
                        <span>#{tag}</span>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-950/40">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleLike(viewingPost)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors tabular-nums ${
                    likedIds.includes(viewingPost.id)
                      ? 'bg-rose-950/70 text-rose-300 border border-rose-500/40'
                      : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      likedIds.includes(viewingPost.id) ? 'fill-rose-400 text-rose-400' : ''
                    }`}
                  />
                  <span>Suka ({viewingPost.likesCount || 0})</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyShareText(viewingPost)}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 flex items-center gap-1.5 transition-colors"
                >
                  {copiedPostId === viewingPost.id ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">Disalin</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      <span>Salin Info</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {isTeacher && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingPost;
                      setViewingPost(null);
                      openEditComposer(target);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingPost(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL UPLOAD / EDIT POSTINGAN (KHUSUS PEMBINA/PENGURUS)  */}
      {/* ======================================================== */}
      {showComposerModal && isTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-cyan-500/30 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {editingPost ? 'Edit Postingan Kegiatan' : 'Buat Postingan Kegiatan & Informasi'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Unggah dokumentasi kegiatan, berita prestasi, pengumuman, atau informasi IT Club.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowComposerModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPost} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Judul Postingan <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Dokumentasi Workshop Robotika & Arduino Semester Genap"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Kategori Postingan
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as ActivityPostCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    {POST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Tag / Topik (pisahkan dengan koma)
                  </label>
                  <input
                    type="text"
                    value={formTagsInput}
                    onChange={(e) => setFormTagsInput(e.target.value)}
                    placeholder="Contoh: Dokumentasi, Lomba, Coding"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Photo Upload or URL */}
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-cyan-400" />
                    <span>Foto / Poster Kegiatan (Opsional)</span>
                  </label>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setFormImageMode('upload')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        formImageMode === 'upload'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Unggah Foto
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormImageMode('url')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        formImageMode === 'url'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Tautan URL
                    </button>
                  </div>
                </div>

                {formImageMode === 'upload' ? (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isCompressingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4 text-cyan-400" />
                      <span>{isCompressingImage ? 'Mengompresi Foto...' : 'Pilih Foto dari Perangkat'}</span>
                    </button>
                    <span className="text-[11px] text-slate-400">
                      JPG, PNG, atau WebP — otomatis dikompresi agar cepat dimuat.
                    </span>
                  </div>
                ) : (
                  <input
                    type="url"
                    value={formImageUrl.startsWith('data:') || formImageUrl.startsWith('seed:') ? '' : formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="https://contoh.com/foto-kegiatan.jpg"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                )}

                {previewResolved && (
                  <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                    <img
                      src={previewResolved}
                      alt="Pratinjau foto postingan"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-56 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setFormImageUrl('')}
                      className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-950/85 hover:bg-rose-600 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hapus Foto</span>
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Isi Postingan / Informasi Lengkap <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={5}
                  required
                  maxLength={4000}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Tuliskan cerita kegiatan, informasi penting, hasil lomba, atau pengumuman untuk anggota IT Club..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 leading-relaxed"
                />
                <div className="text-right text-[11px] text-slate-500 mt-1 tabular-nums">
                  {formContent.length} / 4000 karakter
                </div>
              </div>

              {/* Optional Attachment Link */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                    <LinkIcon className="w-3.5 h-3.5 text-slate-400" />
                    <span>Tautan Terkait (Opsional)</span>
                  </label>
                  <input
                    type="url"
                    value={formAttachmentUrl}
                    onChange={(e) => setFormAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/... atau YouTube"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Label Tombol Tautan (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={formAttachmentLabel}
                    onChange={(e) => setFormAttachmentLabel(e.target.value)}
                    placeholder="Contoh: Lihat Album Foto Google Drive"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formPinned}
                  onChange={(e) => setFormPinned(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-900 accent-cyan-500"
                />
                <span className="text-xs text-slate-300">
                  Sematkan postingan ini di bagian paling atas halaman Kegiatan
                </span>
              </label>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowComposerModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingPost || isCompressingImage}
                  className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSavingPost
                      ? 'Menyimpan...'
                      : editingPost
                      ? 'Simpan Perubahan'
                      : 'Terbitkan Postingan'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL KONFIRMASI HAPUS POSTINGAN                         */}
      {/* ======================================================== */}
      {deletingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-rose-500/30 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100">
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 mx-auto mb-4">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white text-center mb-2">Hapus Postingan?</h3>
            <p className="text-xs text-slate-400 text-center mb-6 leading-relaxed">
              Postingan <strong className="text-white">"{deletingPost.title}"</strong> akan dihapus
              secara permanen dari halaman Kegiatan dan Cloud Firestore.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingPost(null)}
                className="w-1/2 py-2.5 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="w-1/2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
