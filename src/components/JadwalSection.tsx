import React, { useState } from 'react';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  MapPin, 
  User, 
  Plus, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  ShieldAlert, 
  Layers,
  Sparkles,
  X
} from 'lucide-react';
import { ScheduleItem, DayOfWeek, AdminUser } from '../types';

interface JadwalSectionProps {
  admin: AdminUser;
  scheduleList: ScheduleItem[];
  onAddSchedule: (item: ScheduleItem) => Promise<void> | void;
  onUpdateSchedule: (item: ScheduleItem) => Promise<void> | void;
  onDeleteSchedule: (id: string) => Promise<void> | void;
  onResetSchedules?: () => Promise<number>;
  onOpenAdminModal: () => void;
}

export const JadwalSection: React.FC<JadwalSectionProps> = ({
  admin,
  scheduleList,
  onAddSchedule,
  onUpdateSchedule,
  onDeleteSchedule,
  onResetSchedules,
}) => {
  const [selectedDay, setSelectedDay] = useState<'Semua' | DayOfWeek>('Semua');
  const [selectedRoom, setSelectedRoom] = useState<string>('Semua');
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New / Edit Form state
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<ScheduleItem['category']>('IT Club');
  const [formDay, setFormDay] = useState<DayOfWeek>('Senin');
  const [formStartTime, setFormStartTime] = useState('13:30');
  const [formEndTime, setFormEndTime] = useState('15:30');
  const [formInstructor, setFormInstructor] = useState('Dwi Ambal Aziz, S.Kom');
  const [formRoom, setFormRoom] = useState<ScheduleItem['room']>('Lab Komputer');
  const [formCapacity, setFormCapacity] = useState(36);
  const [formDesc, setFormDesc] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageSuccess, setPageSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const days: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dayOrder: Record<string, number> = {
    Senin: 1,
    Selasa: 2,
    Rabu: 3,
    Kamis: 4,
    Jumat: 5,
    Sabtu: 6,
  };
  const rooms = Array.from(
    new Set(['Semua', 'Lab Komputer', ...scheduleList.map((s) => s.room).filter(Boolean)])
  );

  const filteredSchedule = scheduleList
    .filter((item) => {
      const matchDay = selectedDay === 'Semua' || item.day === selectedDay;
      const matchRoom = selectedRoom === 'Semua' || item.room === selectedRoom;
      return matchDay && matchRoom;
    })
    .sort((a, b) => {
      const dayDiff = (dayOrder[a.day] || 99) - (dayOrder[b.day] || 99);
      if (dayDiff !== 0) return dayDiff;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormError(null);
    setFormTitle('');
    setFormCategory('IT Club');
    setFormDay(selectedDay === 'Semua' ? 'Senin' : selectedDay);
    setFormStartTime('13:30');
    setFormEndTime('15:30');
    setFormInstructor('Dwi Ambal Aziz, S.Kom');
    setFormRoom('Lab Komputer');
    setFormCapacity(36);
    setFormDesc('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (item: ScheduleItem) => {
    setEditingItem(item);
    setFormError(null);
    setFormTitle(item.title || '');
    setFormCategory(item.category || 'IT Club');
    setFormDay(item.day || 'Senin');
    setFormStartTime(item.startTime || '13:30');
    setFormEndTime(item.endTime || '15:30');
    setFormInstructor(item.instructor || '');
    setFormRoom(item.room || 'Lab Komputer');
    setFormCapacity(item.capacity ?? 36);
    setFormDesc(item.description || '');
    setShowAddModal(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setFormError(null);
    setPageSuccess(null);
    setIsSaving(true);

    try {
      if (editingItem) {
        await onUpdateSchedule({
          ...editingItem,
          title: formTitle.trim(),
          category: formCategory,
          day: formDay,
          startTime: formStartTime,
          endTime: formEndTime,
          instructor: formInstructor.trim(),
          room: formRoom,
          capacity: Number(formCapacity),
          description: formDesc.trim(),
        });
        setPageSuccess(`Jadwal "${formTitle.trim()}" berhasil diperbarui.`);
      } else {
        const newItem: ScheduleItem = {
          id: `sch-${Date.now()}`,
          title: formTitle.trim(),
          category: formCategory,
          day: formDay,
          startTime: formStartTime,
          endTime: formEndTime,
          instructor: formInstructor.trim(),
          room: formRoom,
          capacity: Number(formCapacity),
          description: formDesc.trim(),
        };
        await onAddSchedule(newItem);
        setPageSuccess(`Jadwal baru "${newItem.title}" berhasil diterbitkan.`);
      }

      setShowAddModal(false);
    } catch {
      setFormError('Gagal menyimpan jadwal ke Cloud Firestore. Periksa koneksi internet Anda.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = async (item: ScheduleItem) => {
    setPageError(null);
    setPageSuccess(null);
    setDeletingId(item.id);
    try {
      await onDeleteSchedule(item.id);
      setPageSuccess(`Sesi jadwal "${item.title}" berhasil dihapus dari Cloud Firestore.`);
    } catch {
      setPageError(`Gagal menghapus sesi jadwal "${item.title}" dari Cloud Firestore.`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmResetAll = async () => {
    if (!onResetSchedules) return;
    setPageError(null);
    setPageSuccess(null);
    setIsResetting(true);
    try {
      const deletedCount = await onResetSchedules();
      setConfirmResetAll(false);
      setPageSuccess(
        `Berhasil menghapus ${deletedCount} sesi jadwal dari Cloud Firestore. Data lama tidak akan muncul kembali.`
      );
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus seluruh jadwal dari Cloud Firestore.'
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 font-mono text-xs uppercase tracking-wider mb-2">
            <CalendarIcon className="w-4 h-4" />
            <span>Manajemen Penggunaan Fasilitas</span>
          </div>
          <h2 className="text-3xl font-extrabold text-white tracking-tight">
            Jadwal Laboratorium &amp; IT Club
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Alokasi jam praktikum kelas reguler, sesi club sepulang sekolah, serta slot maintenance hardware.
          </p>
        </div>

        {/* Teacher Role Status / Action */}
        {admin.isAuthenticated && (
          <div className="flex flex-wrap items-center gap-2.5">
            {admin.role === 'guru_admin' && onResetSchedules && scheduleList.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-bold transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Jadwal ({scheduleList.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold hover:opacity-95 shadow-md shadow-cyan-500/20"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jadwal Sesi</span>
            </button>
          </div>
        )}
      </div>

      {confirmResetAll && admin.isAuthenticated && admin.role === 'guru_admin' && (
        <div className="mb-6 p-4 rounded-2xl bg-rose-950/60 border border-rose-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-100">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>
              Hapus seluruh <strong>{scheduleList.length} sesi jadwal</strong> saat ini dari Cloud Firestore? Jadwal contoh lama tidak akan muncul kembali setelah dihapus.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isResetting}
              onClick={() => setConfirmResetAll(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-300 text-xs font-semibold hover:text-white"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isResetting}
              onClick={handleConfirmResetAll}
              className="px-3.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold disabled:opacity-50"
            >
              {isResetting ? 'Menghapus...' : 'Ya, Hapus Semua'}
            </button>
          </div>
        </div>
      )}

      {pageSuccess && (
        <div className="mb-6 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{pageSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageSuccess(null)}
            className="text-emerald-300 hover:text-white"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pageError && (
        <div className="mb-6 p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="text-rose-300 hover:text-white"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters: Day Selector & Room Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 bg-[#0b1120] p-3 rounded-2xl border border-slate-800">
        
        {/* Days segmented control */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setSelectedDay('Semua')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              selectedDay === 'Semua'
                ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            Semua ({scheduleList.length})
          </button>
          {days.map((day) => {
            const isSelected = selectedDay === day;
            const dayCount = scheduleList.filter((s) => s.day === day).length;
            return (
              <button
                type="button"
                key={day}
                onClick={() => setSelectedDay(day)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  isSelected
                    ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                {day}
                {dayCount > 0 ? ` (${dayCount})` : ''}
              </button>
            );
          })}
        </div>

        {/* Room select */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 shrink-0">Filter Ruang:</span>
          <select
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
          >
            {rooms.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

      </div>

      {/* Schedule Cards Grid */}
      {filteredSchedule.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-[#0b1120]/60 border border-dashed border-slate-800">
          <CalendarIcon className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h4 className="text-base font-semibold text-white">
            {selectedDay === 'Semua'
              ? 'Belum ada sesi jadwal laboratorium tersimpan'
              : `Tidak ada sesi jadwal pada hari ${selectedDay}`}
          </h4>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            Laboratorium dalam status standby bebas atau dapat dipesan untuk sesi workshop tambahan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredSchedule.map((item) => {
            const isItClub = item.category === 'IT Club';
            const isReguler = item.category === 'Kelas Reguler';
            const isMaint = item.category === 'Maintenance';
            const isDeletingThis = deletingId === item.id;

            return (
              <div
                key={item.id}
                className="relative rounded-2xl bg-[#0b1120] border border-slate-800 hover:border-cyan-500/40 p-5 shadow-lg transition-all flex flex-col justify-between group"
              >
                <div>
                  
                  {/* Category & Day/Capacity Badge */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                          isItClub
                            ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/30'
                            : isReguler
                            ? 'bg-violet-950 text-violet-300 border border-violet-500/30'
                            : isMaint
                            ? 'bg-amber-950 text-amber-300 border border-amber-500/30'
                            : 'bg-teal-950 text-teal-300 border border-teal-500/30'
                        }`}
                      >
                        {item.category || 'IT Club'}
                      </span>
                      {selectedDay === 'Semua' && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-900 text-slate-300 border border-slate-700">
                          {item.day}
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] text-slate-400 font-mono">
                      Kapasitas: {item.capacity ?? 36} PC
                    </span>
                  </div>

                  {/* Title */}
                  <h3 className="text-base font-bold text-white mb-2 group-hover:text-cyan-300 transition-colors">
                    {item.title}
                  </h3>

                  {/* Description */}
                  <p className="text-xs text-slate-400 leading-relaxed mb-4">
                    {item.description || '-'}
                  </p>
                </div>

                {/* Footer details */}
                <div className="space-y-2 pt-3 border-t border-slate-800/80 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="font-mono text-cyan-200">
                      {item.startTime} - {item.endTime} WIB
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span className="truncate">{item.room || 'Lab Komputer'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span className="truncate">{item.instructor || '-'}</span>
                  </div>

                  {/* Admin Edit/Delete Actions */}
                  {admin.isAuthenticated && (
                    <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-cyan-950 text-slate-300 hover:text-cyan-300 transition-colors disabled:opacity-50"
                        title="Edit Sesi Ini"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => handleDeleteClick(item)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-red-950 text-slate-300 hover:text-red-400 transition-colors disabled:opacity-50 text-[11px] font-semibold"
                        title="Hapus Sesi Ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isDeletingThis ? 'Menghapus...' : 'Hapus'}</span>
                      </button>
                    </div>
                  )}

                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: ADD / EDIT SCHEDULE */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#0b1120] border border-cyan-500/40 p-6 sm:p-8 shadow-2xl">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-bold text-white mb-1">
              {editingItem ? 'Edit Sesi Jadwal Lab' : 'Tambah Sesi Jadwal Baru'}
            </h3>
            <p className="text-xs text-slate-400 mb-6">
              Diatur oleh Instruktur Guru: {admin.name}
            </p>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Nama Kegiatan / Topik Sesi
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Praktikum C# Windows Forms & Database"
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Hari
                  </label>
                  <select
                    value={formDay}
                    onChange={(e) => setFormDay(e.target.value as DayOfWeek)}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as ScheduleItem['category'])}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="IT Club">IT Club</option>
                    <option value="Kelas Reguler">Kelas Reguler</option>
                    <option value="Praktikum">Praktikum</option>
                    <option value="Workshop">Workshop</option>
                    <option value="Maintenance">Maintenance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Jam Selesai
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Ruang Lab
                  </label>
                  <select
                    value={formRoom}
                    onChange={(e) => setFormRoom(e.target.value as ScheduleItem['room'])}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    {Array.from(
                      new Set(['Lab Komputer', ...rooms.filter((r) => r !== 'Semua'), ...(formRoom ? [formRoom] : [])])
                    ).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Instruktur / Pengajar
                  </label>
                  <input
                    type="text"
                    value={formInstructor}
                    onChange={(e) => setFormInstructor(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Deskripsi Singkat Materi
                </label>
                <textarea
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  rows={2}
                  placeholder="Keterangan materi, software yang digunakan..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold hover:opacity-95 shadow-md shadow-cyan-500/20 disabled:opacity-50"
                >
                  {isSaving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Terbitkan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </section>
  );
};
