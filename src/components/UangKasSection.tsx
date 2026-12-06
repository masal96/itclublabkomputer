import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet,
  Plus,
  Search,
  Download,
  RefreshCw,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Calendar,
  TrendingUp,
  TrendingDown,
  Users,
  CheckCheck,
  ShieldCheck,
  Lock,
  Receipt,
  FileSpreadsheet,
} from 'lucide-react';
import {
  AdminUser,
  AttendanceRecord,
  KasExpense,
  KasExpenseCategory,
  KasMeeting,
  KasPayment,
  KasPaymentStatus,
  Student,
} from '../types';
import { PRIMARY_PEMBINA_EMAIL, signInWithGoogleFirebase } from '../services/firebase';

const EXPENSE_CATEGORIES: KasExpenseCategory[] = [
  'Perlengkapan Lab',
  'Konsumsi',
  'Lomba & Kegiatan',
  'Operasional',
  'Lainnya',
];

function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

function formatDateID(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return new Date(dateStr).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalDateKey(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  } catch {
    return '';
  }
}

function parseKasError(err: unknown): string {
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
    return `Akses Cloud Firestore ditolak. Pastikan Anda terhubung dengan Akun Google Pembina (${PRIMARY_PEMBINA_EMAIL}) melalui tombol verifikasi di atas.`;
  }
  if (lower.includes('timeout') || lower.includes('offline') || lower.includes('unavailable')) {
    return 'Koneksi ke Cloud Firestore sedang terputus atau lambat. Periksa internet Anda lalu coba lagi.';
  }
  return raw || 'Terjadi kesalahan saat memproses data uang kas.';
}

interface UangKasSectionProps {
  admin: AdminUser;
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  meetings: KasMeeting[];
  payments: KasPayment[];
  expenses: KasExpense[];
  isLoading: boolean;
  syncError: string | null;
  onSaveMeeting: (meeting: KasMeeting) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  onSavePayment: (payment: KasPayment) => Promise<void>;
  onBatchSavePayments: (payments: KasPayment[]) => Promise<void>;
  onSaveExpense: (expense: KasExpense) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const UangKasSection: React.FC<UangKasSectionProps> = ({
  admin,
  students,
  attendanceRecords,
  meetings,
  payments,
  expenses,
  isLoading,
  syncError,
  onSaveMeeting,
  onDeleteMeeting,
  onSavePayment,
  onBatchSavePayments,
  onSaveExpense,
  onDeleteExpense,
  onRefresh,
}) => {
  // Strict defense-in-depth guard: never render anything for public or non-Pembina roles
  if (!admin?.isAuthenticated || admin.role !== 'guru_admin') {
    return null;
  }

  const isGoogleVerified = admin.authProvider === 'google';

  const [subTab, setSubTab] = useState<'pertemuan' | 'rekap' | 'pengeluaran'>('pertemuan');
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | KasPaymentStatus>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [rekapFilter, setRekapFilter] = useState<'Semua' | 'Tunggakan' | 'Tertib'>('Semua');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [isBatchSaving, setIsBatchSaving] = useState(false);

  // Modal: Add / Edit Weekly Meeting
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<KasMeeting | null>(null);
  const [meetingWeek, setMeetingWeek] = useState<number>(1);
  const [meetingDate, setMeetingDate] = useState<string>(getTodayDateInput());
  const [meetingTitle, setMeetingTitle] = useState<string>('');
  const [meetingNominal, setMeetingNominal] = useState<number>(5000);
  const [meetingNotes, setMeetingNotes] = useState<string>('');
  const [savingMeeting, setSavingMeeting] = useState(false);
  const [meetingModalError, setMeetingModalError] = useState<string | null>(null);

  // Modal: Delete Meeting Confirmation
  const [deletingMeeting, setDeletingMeeting] = useState<KasMeeting | null>(null);
  const [isDeletingMeeting, setIsDeletingMeeting] = useState(false);

  // Modal: Batch Mark Paid Confirmation
  const [batchConfirmMode, setBatchConfirmMode] = useState<'all' | 'present' | null>(null);

  // Modal: Edit Individual Student Payment (Custom nominal & note)
  const [editingPaymentTarget, setEditingPaymentTarget] = useState<{
    student: Student;
    meeting: KasMeeting;
    existing?: KasPayment;
  } | null>(null);
  const [payFormStatus, setPayFormStatus] = useState<KasPaymentStatus>('Lunas');
  const [payFormAmount, setPayFormAmount] = useState<number>(5000);
  const [payFormNotes, setPayFormNotes] = useState<string>('');
  const [savingPayModal, setSavingPayModal] = useState(false);

  // Modal: Add / Edit Expense
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<KasExpense | null>(null);
  const [expDate, setExpDate] = useState<string>(getTodayDateInput());
  const [expTitle, setExpTitle] = useState<string>('');
  const [expCategory, setExpCategory] = useState<KasExpenseCategory>('Perlengkapan Lab');
  const [expAmount, setExpAmount] = useState<number>(10000);
  const [expNotes, setExpNotes] = useState<string>('');
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseModalError, setExpenseModalError] = useState<string | null>(null);

  // Modal: Delete Expense Confirmation
  const [deletingExpense, setDeletingExpense] = useState<KasExpense | null>(null);
  const [isDeletingExpense, setIsDeletingExpense] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  // Auto-select latest meeting when meetings list loads or changes
  useEffect(() => {
    if (meetings.length === 0) {
      setSelectedMeetingId('');
      return;
    }
    const exists = meetings.some((m) => m.id === selectedMeetingId);
    if (!exists) {
      setSelectedMeetingId(meetings[0].id);
    }
  }, [meetings, selectedMeetingId]);

  const activeStudents = useMemo(() => {
    return [...students]
      .filter((s) => s.status !== 'Alumni')
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [students]);

  const uniqueClasses = useMemo(() => {
    const set = new Set(activeStudents.map((s) => s.class).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [activeStudents]);

  const selectedMeeting = useMemo(
    () => meetings.find((m) => m.id === selectedMeetingId) || null,
    [meetings, selectedMeetingId]
  );

  // Fast payment lookup map: `${meetingId}__${studentId}` -> KasPayment
  const paymentMap = useMemo(() => {
    const map = new Map<string, KasPayment>();
    for (const p of payments) {
      map.set(`${p.meetingId}__${p.studentId}`, p);
    }
    return map;
  }, [payments]);

  // Attendance lookup for selected meeting date
  const presentStudentIdsOnMeetingDate = useMemo(() => {
    const set = new Set<string>();
    if (!selectedMeeting?.date) return set;
    for (const rec of attendanceRecords) {
      if (rec.isPembina) continue;
      if (getLocalDateKey(rec.timestamp) === selectedMeeting.date) {
        set.add(rec.studentId);
      }
    }
    return set;
  }, [attendanceRecords, selectedMeeting]);

  // Global Financial KPIs
  const financialSummary = useMemo(() => {
    const totalIncome = payments.reduce((sum, p) => sum + (p.status === 'Lunas' ? Number(p.amount || 0) : 0), 0);
    const totalPaidEntries = payments.filter((p) => p.status === 'Lunas').length;
    const totalExpense = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const balance = totalIncome - totalExpense;
    return {
      totalIncome,
      totalPaidEntries,
      totalExpense,
      balance,
    };
  }, [payments, expenses]);

  // Selected meeting stats
  const selectedMeetingStats = useMemo(() => {
    if (!selectedMeeting) {
      return { lunasCount: 0, belumCount: 0, bebasCount: 0, collected: 0, target: 0 };
    }
    let lunasCount = 0;
    let bebasCount = 0;
    let collected = 0;
    for (const std of activeStudents) {
      const p = paymentMap.get(`${selectedMeeting.id}__${std.id}`);
      if (p?.status === 'Lunas') {
        lunasCount += 1;
        collected += Number(p.amount || 0);
      } else if (p?.status === 'Bebas Kas') {
        bebasCount += 1;
      }
    }
    const wajibCount = Math.max(0, activeStudents.length - bebasCount);
    const belumCount = Math.max(0, wajibCount - lunasCount);
    const target = wajibCount * Number(selectedMeeting.nominal || 0);
    return { lunasCount, belumCount, bebasCount, collected, target };
  }, [selectedMeeting, activeStudents, paymentMap]);

  // Filtered students for Selected Meeting tab
  const filteredMeetingStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStudents.filter((std) => {
      if (classFilter !== 'Semua' && std.class !== classFilter) return false;
      const p = selectedMeeting ? paymentMap.get(`${selectedMeeting.id}__${std.id}`) : undefined;
      const currentStatus: KasPaymentStatus = p?.status || 'Belum Bayar';
      if (statusFilter !== 'Semua' && currentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        std.name.toLowerCase().includes(q) ||
        std.class.toLowerCase().includes(q) ||
        std.nisn.toLowerCase().includes(q) ||
        std.division.toLowerCase().includes(q)
      );
    });
  }, [activeStudents, classFilter, statusFilter, searchQuery, selectedMeeting, paymentMap]);

  // Rekap Per Anggota across all meetings
  const meetingsChronological = useMemo(() => {
    return [...meetings].sort((a, b) => {
      const d = (a.date || '').localeCompare(b.date || '');
      if (d !== 0) return d;
      return (a.weekNumber || 0) - (b.weekNumber || 0);
    });
  }, [meetings]);

  const studentRecapRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStudents
      .map((std) => {
        let paidWeeks = 0;
        let unpaidWeeks = 0;
        let exemptWeeks = 0;
        let totalPaidAmount = 0;
        let totalArrearsAmount = 0;

        for (const mtg of meetingsChronological) {
          const p = paymentMap.get(`${mtg.id}__${std.id}`);
          if (p?.status === 'Lunas') {
            paidWeeks += 1;
            totalPaidAmount += Number(p.amount || 0);
          } else if (p?.status === 'Bebas Kas') {
            exemptWeeks += 1;
          } else {
            unpaidWeeks += 1;
            totalArrearsAmount += Number(mtg.nominal || 0);
          }
        }
        return {
          student: std,
          paidWeeks,
          unpaidWeeks,
          exemptWeeks,
          totalPaidAmount,
          totalArrearsAmount,
        };
      })
      .filter((row) => {
        if (classFilter !== 'Semua' && row.student.class !== classFilter) return false;
        if (rekapFilter === 'Tunggakan' && row.unpaidWeeks === 0) return false;
        if (rekapFilter === 'Tertib' && row.unpaidWeeks > 0) return false;
        if (!q) return true;
        return (
          row.student.name.toLowerCase().includes(q) ||
          row.student.class.toLowerCase().includes(q) ||
          row.student.nisn.toLowerCase().includes(q)
        );
      });
  }, [activeStudents, meetingsChronological, paymentMap, classFilter, rekapFilter, searchQuery]);

  // Buku Kas Chronological Ledger (Weekly Income Totals + Expenses)
  const ledgerEntries = useMemo(() => {
    const items: Array<{
      id: string;
      date: string;
      type: 'Masuk' | 'Keluar';
      title: string;
      subtitle: string;
      amount: number;
    }> = [];

    for (const mtg of meetingsChronological) {
      const mtgPayments = payments.filter((p) => p.meetingId === mtg.id && p.status === 'Lunas');
      const total = mtgPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      if (total > 0 || mtgPayments.length > 0) {
        items.push({
          id: `in-${mtg.id}`,
          date: mtg.date,
          type: 'Masuk',
          title: `Kas Minggu ke-${mtg.weekNumber}: ${mtg.title}`,
          subtitle: `${mtgPayments.length} anggota lunas`,
          amount: total,
        });
      }
    }

    for (const exp of expenses) {
      items.push({
        id: `out-${exp.id}`,
        date: exp.date,
        type: 'Keluar',
        title: exp.title,
        subtitle: exp.category + (exp.notes ? ` · ${exp.notes}` : ''),
        amount: Number(exp.amount || 0),
      });
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    const withBalance = items.map((item) => {
      running += item.type === 'Masuk' ? item.amount : -item.amount;
      return { ...item, runningBalance: running };
    });
    return withBalance.reverse();
  }, [meetingsChronological, payments, expenses]);

  // Handlers
  const handleConnectGooglePembina = async () => {
    setIsConnectingGoogle(true);
    try {
      await signInWithGoogleFirebase();
      showToast('Akun Google Pembina berhasil terhubung. Memuat data uang kas dari Cloud Firestore...');
      setTimeout(() => {
        onRefresh().catch(() => {});
      }, 400);
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
      showToast('Data uang kas berhasil disinkronkan dari Cloud Firestore.');
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const openNewMeetingModal = () => {
    const nextWeek = meetings.reduce((max, m) => Math.max(max, Number(m.weekNumber || 0)), 0) + 1;
    const lastNominal = meetings[0]?.nominal ?? 5000;
    setEditingMeeting(null);
    setMeetingWeek(nextWeek);
    setMeetingDate(getTodayDateInput());
    setMeetingTitle(`Pertemuan Rutin Minggu ke-${nextWeek}`);
    setMeetingNominal(lastNominal);
    setMeetingNotes('');
    setMeetingModalError(null);
    setShowMeetingModal(true);
  };

  const openEditMeetingModal = (mtg: KasMeeting) => {
    setEditingMeeting(mtg);
    setMeetingWeek(mtg.weekNumber);
    setMeetingDate(mtg.date);
    setMeetingTitle(mtg.title);
    setMeetingNominal(mtg.nominal);
    setMeetingNotes(mtg.notes || '');
    setMeetingModalError(null);
    setShowMeetingModal(true);
  };

  const handleSubmitMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = meetingTitle.trim();
    if (cleanTitle.length < 3) {
      setMeetingModalError('Judul pertemuan minimal 3 karakter.');
      return;
    }
    if (!meetingDate) {
      setMeetingModalError('Tanggal pertemuan wajib diisi.');
      return;
    }

    const payload: KasMeeting = {
      id: editingMeeting
        ? editingMeeting.id
        : `kas-mtg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      weekNumber: Math.max(1, Math.round(Number(meetingWeek) || 1)),
      date: meetingDate,
      title: cleanTitle,
      nominal: Math.max(0, Math.round(Number(meetingNominal) || 0)),
      notes: meetingNotes.trim() || undefined,
      createdBy: editingMeeting?.createdBy || admin.name || 'Guru Pembina',
      createdAt: editingMeeting?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSavingMeeting(true);
    setMeetingModalError(null);
    try {
      await onSaveMeeting(payload);
      setSelectedMeetingId(payload.id);
      setShowMeetingModal(false);
      showToast(
        editingMeeting
          ? `Pertemuan Minggu ke-${payload.weekNumber} berhasil diperbarui.`
          : `Pertemuan Minggu ke-${payload.weekNumber} berhasil dibuat & tersimpan di Cloud Firestore.`
      );
    } catch (err) {
      setMeetingModalError(parseKasError(err));
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleConfirmDeleteMeeting = async () => {
    if (!deletingMeeting) return;
    setIsDeletingMeeting(true);
    try {
      await onDeleteMeeting(deletingMeeting.id);
      showToast(`Pertemuan Minggu ke-${deletingMeeting.weekNumber} dan seluruh catatannya telah dihapus.`);
      setDeletingMeeting(null);
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setIsDeletingMeeting(false);
    }
  };

  const handleQuickStatusToggle = async (
    meeting: KasMeeting,
    student: Student,
    nextStatus: KasPaymentStatus
  ) => {
    const key = `${meeting.id}__${student.id}`;
    const existing = paymentMap.get(key);
    const amount =
      nextStatus === 'Lunas'
        ? existing?.status === 'Lunas' && existing.amount > 0
          ? existing.amount
          : meeting.nominal
        : 0;

    const payload: KasPayment = {
      id: key,
      meetingId: meeting.id,
      studentId: student.id,
      studentName: student.name,
      studentClass: student.class,
      division: student.division,
      status: nextStatus,
      amount,
      paidAt: nextStatus === 'Lunas' ? existing?.paidAt || new Date().toISOString() : undefined,
      notes: existing?.notes,
      recordedBy: admin.name || 'Guru Pembina',
      updatedAt: new Date().toISOString(),
    };

    setSavingStudentId(key);
    try {
      await onSavePayment(payload);
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setSavingStudentId(null);
    }
  };

  const openEditPaymentModal = (meeting: KasMeeting, student: Student) => {
    const existing = paymentMap.get(`${meeting.id}__${student.id}`);
    setEditingPaymentTarget({ student, meeting, existing });
    setPayFormStatus(existing?.status || 'Lunas');
    setPayFormAmount(
      existing ? (existing.status === 'Lunas' ? existing.amount : meeting.nominal) : meeting.nominal
    );
    setPayFormNotes(existing?.notes || '');
  };

  const handleSubmitPaymentModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPaymentTarget) return;
    const { student, meeting, existing } = editingPaymentTarget;
    const key = `${meeting.id}__${student.id}`;
    const amount = payFormStatus === 'Lunas' ? Math.max(0, Math.round(Number(payFormAmount) || 0)) : 0;

    const payload: KasPayment = {
      id: key,
      meetingId: meeting.id,
      studentId: student.id,
      studentName: student.name,
      studentClass: student.class,
      division: student.division,
      status: payFormStatus,
      amount,
      paidAt: payFormStatus === 'Lunas' ? existing?.paidAt || new Date().toISOString() : undefined,
      notes: payFormNotes.trim() || undefined,
      recordedBy: admin.name || 'Guru Pembina',
      updatedAt: new Date().toISOString(),
    };

    setSavingPayModal(true);
    try {
      await onSavePayment(payload);
      setEditingPaymentTarget(null);
      showToast(`Catatan kas ${student.name} berhasil disimpan.`);
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setSavingPayModal(false);
    }
  };

  const handleExecuteBatchMarkPaid = async () => {
    if (!selectedMeeting || !batchConfirmMode) return;
    const targets = activeStudents.filter((std) => {
      if (batchConfirmMode === 'present' && !presentStudentIdsOnMeetingDate.has(std.id)) {
        return false;
      }
      const existing = paymentMap.get(`${selectedMeeting.id}__${std.id}`);
      return existing?.status !== 'Lunas' && existing?.status !== 'Bebas Kas';
    });

    if (targets.length === 0) {
      setBatchConfirmMode(null);
      showToast('Semua anggota pada kelompok tersebut sudah berstatus Lunas atau Bebas Kas.');
      return;
    }

    const now = new Date().toISOString();
    const batchPayloads: KasPayment[] = targets.map((std) => ({
      id: `${selectedMeeting.id}__${std.id}`,
      meetingId: selectedMeeting.id,
      studentId: std.id,
      studentName: std.name,
      studentClass: std.class,
      division: std.division,
      status: 'Lunas',
      amount: selectedMeeting.nominal,
      paidAt: now,
      recordedBy: admin.name || 'Guru Pembina',
      updatedAt: now,
    }));

    setIsBatchSaving(true);
    try {
      await onBatchSavePayments(batchPayloads);
      setBatchConfirmMode(null);
      showToast(`${batchPayloads.length} anggota berhasil ditandai Lunas (${formatRupiah(selectedMeeting.nominal)}/orang).`);
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setIsBatchSaving(false);
    }
  };

  const openNewExpenseModal = () => {
    setEditingExpense(null);
    setExpDate(getTodayDateInput());
    setExpTitle('');
    setExpCategory('Perlengkapan Lab');
    setExpAmount(10000);
    setExpNotes('');
    setExpenseModalError(null);
    setShowExpenseModal(true);
  };

  const openEditExpenseModal = (exp: KasExpense) => {
    setEditingExpense(exp);
    setExpDate(exp.date);
    setExpTitle(exp.title);
    setExpCategory(exp.category);
    setExpAmount(exp.amount);
    setExpNotes(exp.notes || '');
    setExpenseModalError(null);
    setShowExpenseModal(true);
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = expTitle.trim();
    const cleanAmount = Math.round(Number(expAmount) || 0);
    if (cleanTitle.length < 3) {
      setExpenseModalError('Nama keperluan pengeluaran minimal 3 karakter.');
      return;
    }
    if (cleanAmount < 1) {
      setExpenseModalError('Nominal pengeluaran harus lebih dari Rp 0.');
      return;
    }

    const payload: KasExpense = {
      id: editingExpense
        ? editingExpense.id
        : `kas-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: expDate,
      title: cleanTitle,
      category: expCategory,
      amount: cleanAmount,
      notes: expNotes.trim() || undefined,
      recordedBy: editingExpense?.recordedBy || admin.name || 'Guru Pembina',
      createdAt: editingExpense?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSavingExpense(true);
    setExpenseModalError(null);
    try {
      await onSaveExpense(payload);
      setShowExpenseModal(false);
      showToast(
        editingExpense
          ? `Pengeluaran "${payload.title}" berhasil diperbarui.`
          : `Pengeluaran "${payload.title}" (${formatRupiah(payload.amount)}) berhasil dicatat.`
      );
    } catch (err) {
      setExpenseModalError(parseKasError(err));
    } finally {
      setSavingExpense(false);
    }
  };

  const handleConfirmDeleteExpense = async () => {
    if (!deletingExpense) return;
    setIsDeletingExpense(true);
    try {
      await onDeleteExpense(deletingExpense.id);
      showToast(`Catatan pengeluaran "${deletingExpense.title}" berhasil dihapus.`);
      setDeletingExpense(null);
    } catch (err) {
      showToast(parseKasError(err), 'error');
    } finally {
      setIsDeletingExpense(false);
    }
  };

  const handleExportCsv = () => {
    const escapeCell = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Nama Anggota',
      'Kelas',
      'Divisi',
      'Pertemuan Lunas',
      'Pertemuan Belum Bayar',
      'Bebas Kas',
      'Total Disetor (Rp)',
      'Estimasi Tunggakan (Rp)',
      ...meetingsChronological.map((m) => `Minggu ${m.weekNumber} (${m.date})`),
    ];

    const rows = studentRecapRows.map((r) => [
      r.student.name,
      r.student.class,
      r.student.division,
      r.paidWeeks,
      r.unpaidWeeks,
      r.exemptWeeks,
      r.totalPaidAmount,
      r.totalArrearsAmount,
      ...meetingsChronological.map((m) => {
        const p = paymentMap.get(`${m.id}__${r.student.id}`);
        if (p?.status === 'Lunas') return `Lunas (${p.amount})`;
        if (p?.status === 'Bebas Kas') return 'Bebas Kas';
        return 'Belum Bayar';
      }),
    ]);

    const summaryLines = [
      '',
      ['RINGKASAN KAS IT CLUB', '', '', '', '', '', '', ''].map(escapeCell).join(','),
      ['Total Kas Masuk', financialSummary.totalIncome].map(escapeCell).join(','),
      ['Total Pengeluaran', financialSummary.totalExpense].map(escapeCell).join(','),
      ['Saldo Kas Bersih', financialSummary.balance].map(escapeCell).join(','),
    ];

    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(',')), ...summaryLines].join(
        '\n'
      );

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan_Uang_Kas_IT_Club_${getTodayDateInput()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Laporan uang kas mingguan berhasil diunduh dalam format CSV.');
  };

  return (
    <section className="py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
            <span className="text-emerald-400 font-semibold">Khusus Guru Pembina</span>
            <span aria-hidden="true">·</span>
            <span>Privat &amp; Terkunci dari Publik</span>
            <span aria-hidden="true">·</span>
            <span>{meetings.length} Pertemuan Tercatat</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight text-balance">
            Uang Kas Mingguan IT Club
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Catat iuran kas anggota setiap pertemuan mingguan, pantau tunggakan per siswa, serta kelola pengeluaran dan saldo kas laboratorium secara aman di Cloud Firestore.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 hover:text-cyan-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
            <span>Sinkronkan</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={meetings.length === 0}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-teal-400" />
            <span>Ekspor CSV</span>
          </button>

          <button
            type="button"
            onClick={openNewMeetingModal}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Pertemuan Baru</span>
          </button>
        </div>
      </div>

      {/* Google Verification Notice (required by hardened Firestore rules when signed in via server passcode) */}
      {(!isGoogleVerified || syncError) && (
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-100 leading-relaxed">
              <div className="font-bold text-amber-300 mb-0.5">
                Verifikasi Akun Google Pembina Diperlukan untuk Akses Database Kas
              </div>
              <p className="text-amber-200/90">
                {syncError ||
                  `Demi menjaga data keuangan benar-benar privat dan tidak bisa dibaca publik, Cloud Firestore hanya mengizinkan baca/tulis dari sesi Login Google Pembina (${PRIMARY_PEMBINA_EMAIL}).`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleConnectGooglePembina}
            disabled={isConnectingGoogle}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{isConnectingGoogle ? 'Menghubungkan...' : 'Verifikasi Google Pembina'}</span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 animate-fadeIn ${
            toast.type === 'error'
              ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
              : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 4-Column Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#0b1120] border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Saldo Kas Saat Ini</span>
            <Wallet className="w-4 h-4 text-cyan-400" />
          </div>
          <div
            className={`text-2xl font-extrabold font-mono tabular-nums tracking-tight ${
              financialSummary.balance >= 0 ? 'text-white' : 'text-rose-400'
            }`}
          >
            {formatRupiah(financialSummary.balance)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            Pemasukan dikurangi pengeluaran
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#0b1120] border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Total Kas Masuk</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-400 tracking-tight">
            {formatRupiah(financialSummary.totalIncome)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {financialSummary.totalPaidEntries} pembayaran lunas · {meetings.length} pertemuan
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#0b1120] border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Total Pengeluaran</span>
            <TrendingDown className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-rose-400 tracking-tight">
            {formatRupiah(financialSummary.totalExpense)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {expenses.length} transaksi pengeluaran
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#0b1120] border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>
              {selectedMeeting ? `Minggu ke-${selectedMeeting.weekNumber}` : 'Pertemuan Terpilih'}
            </span>
            <Users className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-white tracking-tight">
            {selectedMeeting ? formatRupiah(selectedMeetingStats.collected) : 'Rp 0'}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {selectedMeeting
              ? `${selectedMeetingStats.lunasCount} lunas · ${selectedMeetingStats.belumCount} belum bayar`
              : 'Belum ada pertemuan dibuat'}
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setSubTab('pertemuan')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              subTab === 'pertemuan'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Kas Per Pertemuan</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rekap')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              subTab === 'rekap'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Rekap Anggota ({activeStudents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pengeluaran')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              subTab === 'pengeluaran'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Pengeluaran &amp; Buku Kas ({expenses.length})</span>
          </button>
        </div>

        {subTab === 'pengeluaran' && (
          <button
            type="button"
            onClick={openNewExpenseModal}
            className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Pengeluaran</span>
          </button>
        )}
      </div>

      {/* ========================================================== */}
      {/* TAB 1: KAS PER PERTEMUAN MINGGUAN                          */}
      {/* ========================================================== */}
      {subTab === 'pertemuan' && (
        <div className="space-y-5">
          {isLoading && meetings.length === 0 ? (
            <div className="rounded-2xl bg-[#0b1120] border border-slate-800 p-6 space-y-3 animate-pulse">
              <div className="h-5 w-56 bg-slate-800 rounded" />
              <div className="h-10 w-full bg-slate-900 rounded-xl" />
              <div className="h-10 w-full bg-slate-900 rounded-xl" />
              <div className="h-10 w-full bg-slate-900 rounded-xl" />
            </div>
          ) : meetings.length === 0 ? (
            <div className="text-center py-16 px-6 rounded-2xl bg-[#0b1120] border border-slate-800">
              <Wallet className="w-11 h-11 text-slate-600 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-slate-100">Belum Ada Pertemuan Kas Mingguan</h2>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
                Buat pertemuan minggu pertama dan tentukan nominal kas per anggota (misalnya Rp 2.000 atau Rp 5.000), lalu centang pembayaran tiap siswa dengan satu klik.
              </p>
              <button
                type="button"
                onClick={openNewMeetingModal}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Pertemuan Minggu Ke-1</span>
              </button>
            </div>
          ) : (
            <>
              {/* Meeting Selector & Controls */}
              <div className="rounded-2xl bg-[#0b1120] border border-slate-800 p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                    <label
                      htmlFor="kas-meeting-select"
                      className="text-xs font-semibold text-slate-400 whitespace-nowrap"
                    >
                      Pilih Pertemuan:
                    </label>
                    <select
                      id="kas-meeting-select"
                      value={selectedMeetingId}
                      onChange={(e) => setSelectedMeetingId(e.target.value)}
                      className="flex-1 max-w-xl px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-medium focus:outline-none focus:border-cyan-400"
                    >
                      {meetings.map((m) => (
                        <option key={m.id} value={m.id}>
                          Minggu ke-{m.weekNumber} ({formatDateID(m.date)}) — {m.title} [{formatRupiah(m.nominal)}]
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedMeeting && (
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {presentStudentIdsOnMeetingDate.size > 0 && (
                        <button
                          type="button"
                          onClick={() => setBatchConfirmMode('present')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>Lunas yg Hadir ({presentStudentIdsOnMeetingDate.size})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setBatchConfirmMode('all')}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Tandai Semua Lunas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditMeetingModal(selectedMeeting)}
                        title="Edit Detail Pertemuan"
                        className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-cyan-300 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingMeeting(selectedMeeting)}
                        title="Hapus Pertemuan"
                        className="p-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {selectedMeeting && (
                  <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-slate-200 font-semibold">{selectedMeeting.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDateID(selectedMeeting.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        Iuran {formatRupiah(selectedMeeting.nominal)}/siswa
                      </span>
                      {selectedMeeting.notes && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-400">{selectedMeeting.notes}</span>
                        </>
                      )}
                    </div>
                    <div className="font-mono tabular-nums text-slate-300 shrink-0">
                      Terkumpul{' '}
                      <strong className="text-emerald-400">{formatRupiah(selectedMeetingStats.collected)}</strong>
                      {' / '}
                      <span>{formatRupiah(selectedMeetingStats.target)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Filter & Search Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                  {(['Semua', 'Lunas', 'Belum Bayar', 'Bebas Kas'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        statusFilter === st
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 w-full md:w-auto">
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                  >
                    <option value="Semua">Semua Kelas</option>
                    {uniqueClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex-1 md:w-64">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama, NISN, divisi..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>

              {/* High-Density Student Checklist Table */}
              <div className="rounded-2xl bg-[#0b1120] border border-slate-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400 bg-slate-950/60">
                        <th className="py-3 pl-5 pr-3 w-12">No</th>
                        <th className="py-3 px-3">Anggota IT Club</th>
                        <th className="py-3 px-3">Status Pembayaran</th>
                        <th className="py-3 px-3 text-right">Nominal</th>
                        <th className="py-3 pl-3 pr-5 text-right">Rincian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-xs">
                      {filteredMeetingStudents.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400">
                            Tidak ada anggota yang sesuai filter pencarian.
                          </td>
                        </tr>
                      ) : (
                        filteredMeetingStudents.map((std, index) => {
                          if (!selectedMeeting) return null;
                          const key = `${selectedMeeting.id}__${std.id}`;
                          const payment = paymentMap.get(key);
                          const status: KasPaymentStatus = payment?.status || 'Belum Bayar';
                          const amount = status === 'Lunas' ? Number(payment?.amount ?? selectedMeeting.nominal) : 0;
                          const isSavingRow = savingStudentId === key;
                          const attendedDate = presentStudentIdsOnMeetingDate.has(std.id);

                          return (
                            <tr
                              key={std.id}
                              className="hover:bg-slate-900/50 transition-colors"
                            >
                              <td className="py-3 pl-5 pr-3 font-mono tabular-nums text-slate-500">
                                {index + 1}
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-semibold text-slate-100">{std.name}</div>
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                                  <span>{std.class}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{std.division}</span>
                                  {attendedDate && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-emerald-400 font-medium">Hadir di Absensi</span>
                                    </>
                                  )}
                                  {payment?.notes && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-amber-300">{payment.notes}</span>
                                    </>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                                  <button
                                    type="button"
                                    disabled={isSavingRow}
                                    onClick={() => handleQuickStatusToggle(selectedMeeting, std, 'Lunas')}
                                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                      status === 'Lunas'
                                        ? 'bg-emerald-500 text-slate-950 font-bold'
                                        : 'text-slate-400 hover:text-emerald-300'
                                    }`}
                                  >
                                    Lunas
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingRow}
                                    onClick={() => handleQuickStatusToggle(selectedMeeting, std, 'Belum Bayar')}
                                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                      status === 'Belum Bayar'
                                        ? 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                                        : 'text-slate-400 hover:text-amber-300'
                                    }`}
                                  >
                                    Belum
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingRow}
                                    onClick={() => handleQuickStatusToggle(selectedMeeting, std, 'Bebas Kas')}
                                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                      status === 'Bebas Kas'
                                        ? 'bg-slate-700 text-white'
                                        : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    Bebas
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                <span
                                  className={
                                    status === 'Lunas'
                                      ? 'text-emerald-400 font-bold'
                                      : status === 'Bebas Kas'
                                      ? 'text-slate-500'
                                      : 'text-slate-500'
                                  }
                                >
                                  {status === 'Lunas' ? formatRupiah(amount) : status === 'Bebas Kas' ? 'Bebas' : 'Rp 0'}
                                </span>
                              </td>
                              <td className="py-3 pl-3 pr-5 text-right">
                                <button
                                  type="button"
                                  onClick={() => openEditPaymentModal(selectedMeeting, std)}
                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-cyan-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
                                >
                                  Ubah Nominal/Catatan
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 2: REKAP PER ANGGOTA & MATRIKS MINGGUAN                */}
      {/* ========================================================== */}
      {subTab === 'rekap' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {(['Semua', 'Tunggakan', 'Tertib'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setRekapFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    rekapFilter === f
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {f === 'Semua' ? 'Semua Anggota' : f === 'Tunggakan' ? 'Ada Tunggakan' : 'Tertib Lunas'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
              >
                <option value="Semua">Semua Kelas</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 md:w-64">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama atau NISN..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0b1120] border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400 bg-slate-950/60">
                    <th className="py-3 pl-5 pr-3">Anggota</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Lunas</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Tunggakan</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Total Disetor</th>
                    {meetingsChronological.slice(-8).map((m) => (
                      <th
                        key={m.id}
                        className="py-3 px-2 text-center font-mono whitespace-nowrap"
                        title={`${m.title} (${formatDateID(m.date)})`}
                      >
                        M{m.weekNumber}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {studentRecapRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4 + Math.min(8, meetingsChronological.length)}
                        className="py-12 text-center text-slate-400"
                      >
                        Belum ada data rekap untuk filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    studentRecapRows.map((row) => (
                      <tr key={row.student.id} className="hover:bg-slate-900/50 transition-colors">
                        <td className="py-3 pl-5 pr-3">
                          <div className="font-semibold text-slate-100">{row.student.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {row.student.class} · {row.student.division}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-400 font-semibold">
                          {row.paidWeeks} / {meetingsChronological.length}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {row.unpaidWeeks > 0 ? (
                            <span className="text-amber-300 font-semibold">
                              {row.unpaidWeeks}x ({formatRupiah(row.totalArrearsAmount)})
                            </span>
                          ) : (
                            <span className="text-emerald-400">Lunas Semua</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-white font-bold">
                          {formatRupiah(row.totalPaidAmount)}
                        </td>
                        {meetingsChronological.slice(-8).map((m) => {
                          const key = `${m.id}__${row.student.id}`;
                          const p = paymentMap.get(key);
                          const st = p?.status || 'Belum Bayar';
                          const isBusy = savingStudentId === key;
                          return (
                            <td key={m.id} className="py-2 px-1.5 text-center">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleQuickStatusToggle(
                                    m,
                                    row.student,
                                    st === 'Lunas' ? 'Belum Bayar' : 'Lunas'
                                  )
                                }
                                title={`Minggu ${m.weekNumber} (${formatDateID(m.date)}): ${st}. Klik untuk ubah.`}
                                className={`w-7 h-7 rounded-md text-[11px] font-mono font-bold transition-colors ${
                                  st === 'Lunas'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                                    : st === 'Bebas Kas'
                                    ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                                    : 'bg-slate-900 text-amber-400/80 border border-slate-800 hover:border-amber-500/40'
                                }`}
                              >
                                {st === 'Lunas' ? '✓' : st === 'Bebas Kas' ? 'B' : '—'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {meetingsChronological.length > 8 && (
              <div className="px-5 py-2.5 border-t border-slate-800 text-[11px] text-slate-500">
                Menampilkan 8 pertemuan terakhir di matriks. Gunakan tombol Ekspor CSV untuk seluruh riwayat pertemuan.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 3: PENGELUARAN & BUKU KAS KRONOLOGIS                   */}
      {/* ========================================================== */}
      {subTab === 'pengeluaran' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Daftar Pengeluaran */}
          <div className="rounded-2xl bg-[#0b1120] border border-slate-800 overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">Daftar Pengeluaran Kas</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Catatan penggunaan dana kas untuk keperluan IT Club &amp; Lab
                </p>
              </div>
              <button
                type="button"
                onClick={openNewExpenseModal}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>

            {expenses.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Belum ada catatan pengeluaran kas.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-900/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100">{exp.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className="tabular-nums">{formatDateID(exp.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{exp.category}</span>
                        {exp.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-500">{exp.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono tabular-nums font-bold text-rose-400">
                        -{formatRupiah(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditExpenseModal(exp)}
                        title="Edit Pengeluaran"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingExpense(exp)}
                        title="Hapus Pengeluaran"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Buku Kas Kronologis */}
          <div className="rounded-2xl bg-[#0b1120] border border-slate-800 overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800">
              <h2 className="text-sm font-bold text-white">Buku Kas (Mutasi Masuk &amp; Keluar)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Rekap otomatis arus uang kas mingguan dan saldo berjalan
              </p>
            </div>

            {ledgerEntries.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Belum ada transaksi kas yang tercatat.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {ledgerEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-900/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100">{entry.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className="tabular-nums">{formatDateID(entry.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span className={entry.type === 'Masuk' ? 'text-emerald-400' : 'text-rose-400'}>
                          {entry.type}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.subtitle}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-mono tabular-nums font-bold ${
                          entry.type === 'Masuk' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {entry.type === 'Masuk' ? '+' : '-'}
                        {formatRupiah(entry.amount)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                        Saldo {formatRupiah(entry.runningBalance)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: BUAT / EDIT PERTEMUAN MINGGUAN                      */}
      {/* ========================================================== */}
      {showMeetingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl p-6 text-slate-100">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {editingMeeting ? 'Edit Pertemuan Kas Mingguan' : 'Buat Pertemuan Kas Baru'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tentukan minggu ke berapa, tanggal, dan nominal kas per anggota.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMeetingModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitMeeting} className="space-y-4">
              {meetingModalError && (
                <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{meetingModalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pertemuan Minggu Ke-
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={meetingWeek}
                    onChange={(e) => setMeetingWeek(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Tanggal Pertemuan
                  </label>
                  <input
                    type="date"
                    required
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Judul / Agenda Pertemuan
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  placeholder="Contoh: Pertemuan Rutin Minggu ke-1 — Praktikum Arduino"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nominal Kas per Anggota (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000000}
                  step={500}
                  required
                  value={meetingNominal}
                  onChange={(e) => setMeetingNominal(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
                />
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  {[2000, 3000, 5000, 10000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMeetingNominal(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-colors ${
                        meetingNominal === preset
                          ? 'bg-cyan-500 text-slate-950 font-bold'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {formatRupiah(preset)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Catatan Pertemuan (Opsional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={meetingNotes}
                  onChange={(e) => setMeetingNotes(e.target.value)}
                  placeholder="Contoh: Persiapan komponen lomba / kas khusus bulan ini"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowMeetingModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMeeting}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold disabled:opacity-60"
                >
                  {savingMeeting ? 'Menyimpan...' : editingMeeting ? 'Simpan Perubahan' : 'Simpan Pertemuan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: UBAH NOMINAL / CATATAN PEMBAYARAN SISWA             */}
      {/* ========================================================== */}
      {editingPaymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white">{editingPaymentTarget.student.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Minggu ke-{editingPaymentTarget.meeting.weekNumber} · {editingPaymentTarget.student.class}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPaymentTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPaymentModal} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Status Kas</label>
                <select
                  value={payFormStatus}
                  onChange={(e) => {
                    const next = e.target.value as KasPaymentStatus;
                    setPayFormStatus(next);
                    if (next === 'Lunas' && payFormAmount === 0) {
                      setPayFormAmount(editingPaymentTarget.meeting.nominal);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="Lunas">Lunas</option>
                  <option value="Belum Bayar">Belum Bayar</option>
                  <option value="Bebas Kas">Bebas Kas (Izin / Dispensasi)</option>
                </select>
              </div>

              {payFormStatus === 'Lunas' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nominal Dibayar (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step={500}
                    value={payFormAmount}
                    onChange={(e) => setPayFormAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={payFormNotes}
                  onChange={(e) => setPayFormNotes(e.target.value)}
                  placeholder="Contoh: Titip bendahara / bayar 2 minggu sekaligus / izin sakit"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingPaymentTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPayModal}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold disabled:opacity-60"
                >
                  {savingPayModal ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: TAMBAH / EDIT PENGELUARAN KAS                       */}
      {/* ========================================================== */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl p-6 text-slate-100">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {editingExpense ? 'Edit Pengeluaran Kas' : 'Catat Pengeluaran Kas'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Saldo kas otomatis dikurangi sesuai nominal pengeluaran ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitExpense} className="space-y-4">
              {expenseModalError && (
                <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{expenseModalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Keperluan / Nama Pengeluaran
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Contoh: Pembelian Kabel Jumper & Baterai 9V Robotika"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Kategori</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as KasExpenseCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nominal Pengeluaran (Rp)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000000}
                  step={500}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Catatan / Keterangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  placeholder="Contoh: Nota disimpan di map bendahara lab"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold disabled:opacity-60"
                >
                  {savingExpense ? 'Menyimpan...' : editingExpense ? 'Simpan Perubahan' : 'Catat Pengeluaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: KONFIRMASI TANDAI LUNAS MASSAL                      */}
      {/* ========================================================== */}
      {batchConfirmMode && selectedMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-cyan-500/30 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100">
            <h3 className="text-lg font-bold text-white mb-2">
              {batchConfirmMode === 'present'
                ? 'Tandai Anggota Hadir Sebagai Lunas?'
                : 'Tandai Semua Anggota Lunas?'}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-6">
              {batchConfirmMode === 'present'
                ? `Seluruh anggota yang tercatat hadir di absensi pada ${formatDateID(selectedMeeting.date)} dan belum lunas akan ditandai Lunas sebesar ${formatRupiah(selectedMeeting.nominal)}/orang.`
                : `Seluruh anggota aktif yang masih berstatus Belum Bayar pada Minggu ke-${selectedMeeting.weekNumber} akan ditandai Lunas sebesar ${formatRupiah(selectedMeeting.nominal)}/orang. Anggota berstatus Bebas Kas tetap dipertahankan.`}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isBatchSaving}
                onClick={() => setBatchConfirmMode(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isBatchSaving}
                onClick={handleExecuteBatchMarkPaid}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-60"
              >
                {isBatchSaving ? 'Memproses...' : 'Ya, Tandai Lunas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: KONFIRMASI HAPUS PERTEMUAN                          */}
      {/* ========================================================== */}
      {deletingMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-rose-500/30 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100">
            <h3 className="text-lg font-bold text-white mb-2">Hapus Pertemuan Kas?</h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-6">
              Pertemuan <strong className="text-white">Minggu ke-{deletingMeeting.weekNumber} ({deletingMeeting.title})</strong> beserta seluruh catatan pembayaran anggotanya pada minggu tersebut akan dihapus permanen dari Cloud Firestore.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeletingMeeting}
                onClick={() => setDeletingMeeting(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeletingMeeting}
                onClick={handleConfirmDeleteMeeting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-60"
              >
                {isDeletingMeeting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: KONFIRMASI HAPUS PENGELUARAN                        */}
      {/* ========================================================== */}
      {deletingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0f172a] border border-rose-500/30 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100">
            <h3 className="text-lg font-bold text-white mb-2">Hapus Catatan Pengeluaran?</h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-6">
              Pengeluaran <strong className="text-white">"{deletingExpense.title}"</strong> sebesar{' '}
              <span className="font-mono text-rose-300">{formatRupiah(deletingExpense.amount)}</span> akan dihapus dari Buku Kas.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeletingExpense}
                onClick={() => setDeletingExpense(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeletingExpense}
                onClick={handleConfirmDeleteExpense}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-60"
              >
                {isDeletingExpense ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
