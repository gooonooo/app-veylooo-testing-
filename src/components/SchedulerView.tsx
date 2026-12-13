import React, { useMemo, useState } from 'react';
import { Calendar, Check, Clock, Copy, MapPin, Plus, Trash2 } from 'lucide-react';
import { CrmActions } from '../hooks/useCrmData';
import { BookingLink, CustomFieldDefinition } from '../types/crm';
import { offsetDaysISO } from '../utils/formatters';
import { SelectedRecord } from './RecordDetailDrawer';

interface SchedulerViewProps {
  bookingLinks: BookingLink[];
  customFields: CustomFieldDefinition[];
  actions: CrmActions;
  onSelectRecord: (record: SelectedRecord) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const SchedulerView: React.FC<SchedulerViewProps> = ({
  bookingLinks,
  customFields,
  actions,
  onSelectRecord,
}) => {
  const contactCustomFields = customFields.filter((f) => f.entity === 'contact');

  const [selectedLinkId, setSelectedLinkId] = useState<string>(bookingLinks[0]?.id || '');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Booking Link form
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [locationOrUrl, setLocationOrUrl] = useState('Google Meet');
  const [availableDays, setAvailableDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [startHour, setStartHour] = useState('9');
  const [endHour, setEndHour] = useState('17');
  const [mappedFieldIds, setMappedFieldIds] = useState<string[]>([]);

  // Public Simulator State
  const upcomingDates = useMemo(
    () => [offsetDaysISO(1), offsetDaysISO(2), offsetDaysISO(3), offsetDaysISO(4)],
    []
  );
  const [selectedDate, setSelectedDate] = useState(upcomingDates[0]);
  const [selectedSlot, setSelectedSlot] = useState('10:00');
  const [guestFirst, setGuestFirst] = useState('');
  const [guestLast, setGuestLast] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestCompany, setGuestCompany] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestNotes, setGuestNotes] = useState('');
  const [guestCustomValues, setGuestCustomValues] = useState<Record<string, string>>({});
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookedResult, setBookedResult] = useState<{ contactId: string; dealId: string } | null>(
    null
  );

  const activeLink = useMemo(
    () => bookingLinks.find((b) => b.id === selectedLinkId) || bookingLinks[0] || null,
    [bookingLinks, selectedLinkId]
  );

  const generatedSlots = useMemo(() => {
    if (!activeLink) return [];
    const slots: string[] = [];
    const step = Math.max(15, activeLink.durationMinutes);
    let minutes = activeLink.startHour * 60;
    const endMinutes = activeLink.endHour * 60;
    while (minutes + step <= endMinutes && slots.length < 12) {
      const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
      const mm = String(minutes % 60).padStart(2, '0');
      slots.push(`${hh}:${mm}`);
      minutes += Math.max(30, step);
    }
    return slots;
  }, [activeLink]);

  const linkCustomFields = useMemo(() => {
    if (!activeLink) return [];
    return contactCustomFields.filter((f) => activeLink.customFieldIds.includes(f.id));
  }, [activeLink, contactCustomFields]);

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cleanSlug =
      slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') ||
      title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const id = await actions.createBookingLink({
      slug: cleanSlug,
      title: title.trim(),
      durationMinutes: Number(durationMinutes) || 30,
      locationOrUrl: locationOrUrl.trim() || 'Google Meet',
      availableDays: availableDays.length > 0 ? availableDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      startHour: Number(startHour) || 9,
      endHour: Math.max((Number(startHour) || 9) + 1, Number(endHour) || 17),
      active: true,
      bookingsCount: 0,
      customFieldIds: mappedFieldIds,
    });
    setSelectedLinkId(id);
    setCreating(false);
    setTitle('');
    setSlug('');
    setMappedFieldIds([]);
  };

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLink || !guestFirst.trim() || !guestLast.trim() || !guestEmail.trim()) return;
    setSubmittingBooking(true);
    try {
      const res = await actions.bookMeetingSlot(activeLink, {
        firstName: guestFirst.trim(),
        lastName: guestLast.trim(),
        email: guestEmail.trim(),
        companyName: guestCompany.trim(),
        phone: guestPhone.trim(),
        date: selectedDate,
        slotTime: selectedSlot || generatedSlots[0] || '10:00',
        notes: guestNotes.trim(),
        customValues: guestCustomValues,
      });
      setBookedResult(res);
      setGuestFirst('');
      setGuestLast('');
      setGuestEmail('');
      setGuestCompany('');
      setGuestPhone('');
      setGuestNotes('');
      setGuestCustomValues({});
    } finally {
      setSubmittingBooking(false);
    }
  };

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Booking Links & Config */}
      <div className="lg:col-span-5 min-w-0 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 font-display">
                Meeting Booking Links
              </h2>
              <p className="text-xs text-slate-500">
                Built-in Calendly alternative synced directly to your CRM
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creating ? 'Close' : 'New Link'}</span>
            </button>
          </div>

          {creating && (
            <form onSubmit={handleCreateLink} className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Meeting Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 20-Min Discovery Call"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">URL Slug</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="discovery-call"
                    className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Duration</label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="15">15 min</option>
                    <option value="30">30 min</option>
                    <option value="45">45 min</option>
                    <option value="60">60 min</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">From</label>
                  <input
                    type="number"
                    min={0}
                    max={22}
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                    className="w-full h-8 px-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">To</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={endHour}
                    onChange={(e) => setEndHour(e.target.value)}
                    className="w-full h-8 px-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={locationOrUrl}
                    onChange={(e) => setLocationOrUrl(e.target.value)}
                    className="w-full h-8 px-2 text-xs bg-white border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">Available Days</span>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((day) => {
                    const active = availableDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`px-2 py-1 text-xs rounded-md border cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
              {contactCustomFields.length > 0 && (
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Collect Contact Custom Fields
                  </span>
                  <div className="space-y-1">
                    {contactCustomFields.map((cf) => (
                      <label key={cf.id} className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={mappedFieldIds.includes(cf.id)}
                          onChange={(e) =>
                            setMappedFieldIds((prev) =>
                              e.target.checked ? [...prev, cf.id] : prev.filter((id) => id !== cf.id)
                            )
                          }
                        />
                        <span>{cf.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Save Booking Link
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {bookingLinks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No booking links created yet.
              </div>
            ) : (
              bookingLinks.map((link) => {
                const isSelected = activeLink?.id === link.id;
                return (
                  <div
                    key={link.id}
                    onClick={() => {
                      setSelectedLinkId(link.id);
                      setBookedResult(null);
                    }}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{link.title}</p>
                        <p className="text-xs font-mono text-slate-500 truncate mt-0.5">
                          /book/{link.slug}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard?.writeText(
                              `${window.location.origin}/book/${link.slug}`
                            );
                            setCopiedId(link.id);
                            setTimeout(() => setCopiedId(null), 1800);
                          }}
                          className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === link.id ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === link.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            actions.deleteBookingLink(link.id);
                          }}
                          aria-label={`Delete ${link.title}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{link.durationMinutes} min</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span>{link.locationOrUrl}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {link.bookingsCount} booked
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right: Public Booking Simulator */}
      <div className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        {!activeLink ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Select or create a booking link to preview the live scheduling experience.
          </div>
        ) : (
          <form onSubmit={handleBookSlot} className="space-y-5">
            <div className="pb-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-blue-700">
                  Live Public Booking Page Simulator
                </span>
                <h3 className="mt-0.5 text-lg font-bold text-slate-900 font-display">
                  {activeLink.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {activeLink.durationMinutes} min · {activeLink.locationOrUrl} · Auto-creates Contact, Meeting &amp; Deal
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  actions.updateBookingLink(activeLink.id, { active: !activeLink.active })
                }
                className={`px-3 py-1 text-xs font-medium border rounded-md cursor-pointer ${
                  activeLink.active
                    ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                    : 'text-slate-500 border-slate-200 bg-slate-50'
                }`}
              >
                {activeLink.active ? 'Accepting Bookings' : 'Paused'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Date & Slot Picker */}
              <div className="space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    1. Pick a Date
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {upcomingDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedDate(d)}
                        className={`p-2 text-xs font-mono tabular-nums border rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          selectedDate === d
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{d}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    2. Pick a Time Slot ({activeLink.durationMinutes} min)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {generatedSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-2 text-xs font-mono tabular-nums border rounded-lg cursor-pointer ${
                          selectedSlot === slot
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Guest Details */}
              <div className="space-y-3">
                <span className="block text-xs font-semibold text-slate-700">
                  3. Guest Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="First Name *"
                    value={guestFirst}
                    onChange={(e) => setGuestFirst(e.target.value)}
                    className="h-9 px-3 text-sm border border-slate-200 rounded-lg min-w-0"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Last Name *"
                    value={guestLast}
                    onChange={(e) => setGuestLast(e.target.value)}
                    className="h-9 px-3 text-sm border border-slate-200 rounded-lg min-w-0"
                  />
                </div>
                <input
                  type="email"
                  required
                  placeholder="Work Email *"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Company"
                    value={guestCompany}
                    onChange={(e) => setGuestCompany(e.target.value)}
                    className="h-9 px-3 text-sm border border-slate-200 rounded-lg min-w-0"
                  />
                  <input
                    type="text"
                    placeholder="Phone / WhatsApp"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    className="h-9 px-3 text-sm border border-slate-200 rounded-lg min-w-0"
                  />
                </div>

                {linkCustomFields.map((cf) => (
                  <div key={cf.id}>
                    <label className="block text-xs text-slate-600 mb-1">{cf.label}</label>
                    {cf.type === 'select' ? (
                      <select
                        value={guestCustomValues[cf.id] || ''}
                        onChange={(e) =>
                          setGuestCustomValues((prev) => ({ ...prev, [cf.id]: e.target.value }))
                        }
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="">Select...</option>
                        {cf.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'}
                        value={guestCustomValues[cf.id] || ''}
                        onChange={(e) =>
                          setGuestCustomValues((prev) => ({ ...prev, [cf.id]: e.target.value }))
                        }
                        className="w-full h-8 px-2.5 text-xs border border-slate-200 rounded-lg"
                      />
                    )}
                  </div>
                ))}

                <textarea
                  rows={2}
                  placeholder="What would you like to discuss?"
                  value={guestNotes}
                  onChange={(e) => setGuestNotes(e.target.value)}
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-lg"
                />

                <button
                  type="submit"
                  disabled={submittingBooking || !activeLink.active}
                  className="w-full h-9 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  {submittingBooking
                    ? 'Booking Slot...'
                    : `Confirm Booking (${selectedDate} @ ${selectedSlot})`}
                </button>
              </div>
            </div>

            {bookedResult && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <span>
                  Meeting scheduled! Created Contact, Discovery Deal, and Calendar Activity.
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectRecord({ kind: 'contact', id: bookedResult.contactId })}
                    className="font-semibold underline cursor-pointer"
                  >
                    Open Contact
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectRecord({ kind: 'deal', id: bookedResult.dealId })}
                    className="font-semibold underline cursor-pointer"
                  >
                    Open Deal
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
