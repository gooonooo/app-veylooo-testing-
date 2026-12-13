import React, { useMemo, useState } from 'react';
import { Check, Copy, Layers, Mail, MessageCircle, Plus, Send, Trash2 } from 'lucide-react';
import type { OutreachBatchJobPayload } from '../hooks/useBackgroundJobs';
import { CrmActions } from '../hooks/useCrmData';
import { buildWhatsAppLaunchUrl } from '../lib/whatsapp';
import {
  CAMPAIGN_KINDS,
  CAMPAIGN_STATUSES,
  Campaign,
  CampaignKind,
  CampaignStatus,
  Contact,
  CustomFieldDefinition,
  FIELD_LIMITS,
} from '../types/crm';

interface CampaignsViewProps {
  campaigns: Campaign[];
  contacts: Contact[];
  customFields: CustomFieldDefinition[];
  actions: CrmActions;
  onEnqueueOutreachBatch?: (payload: OutreachBatchJobPayload, label: string) => Promise<void>;
  onJumpToContact: (contactId: string) => void;
  defaultCountryCode?: string;
  isDemoMode?: boolean;
  onRequireAuth?: (featureName: string) => void;
}

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  campaigns,
  contacts,
  customFields,
  actions,
  onEnqueueOutreachBatch,
  onJumpToContact,
  defaultCountryCode = '+1',
  isDemoMode = false,
  onRequireAuth,
}) => {
  const contactCustomFields = customFields.filter((f) => f.entity === 'contact');

  const [selectedId, setSelectedId] = useState<string>(campaigns[0]?.id || '');
  const [creating, setCreating] = useState(false);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedId) || campaigns[0] || null,
    [campaigns, selectedId]
  );

  // Composer state
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<CampaignKind>('Email Template');
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newMappedFields, setNewMappedFields] = useState<string[]>([]);

  // Send template to contact state
  const [targetContactId, setTargetContactId] = useState<string>(contacts[0]?.id || '');
  const [sendFeedback, setSendFeedback] = useState<string | null>(null);
  const [batchScope, setBatchScope] = useState<'all' | 'leads' | 'custom'>('all');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [queueingBatch, setQueueingBatch] = useState(false);

  // Lead form live submission simulator
  const [formFirst, setFormFirst] = useState('');
  const [formLast, setFormLast] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formCustomValues, setFormCustomValues] = useState<Record<string, string>>({});
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formCreatedId, setFormCreatedId] = useState<string | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === targetContactId) || contacts[0] || null,
    [contacts, targetContactId]
  );

  const mappedFormFields = useMemo(() => {
    if (!activeCampaign) return [];
    const ids = activeCampaign.mappedCustomFieldIds || [];
    return contactCustomFields.filter((f) => ids.includes(f.id));
  }, [activeCampaign, contactCustomFields]);

  const renderTokens = (text: string, contact: Contact | null): string => {
    if (!contact) return text;
    return text
      .replace(/\{\{first_name\}\}/gi, contact.firstName)
      .replace(/\{\{last_name\}\}/gi, contact.lastName)
      .replace(/\{\{company_name\}\}/gi, contact.companyName || 'your team')
      .replace(/\{\{email\}\}/gi, contact.email);
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = await actions.createCampaign({
      kind: newKind,
      name: newName.trim(),
      subject: newSubject.trim(),
      body: newBody.trim(),
      status: 'Active',
      sentCount: 0,
      replyCount: 0,
      conversionCount: 0,
      mappedCustomFieldIds: newKind === 'Lead Form' ? newMappedFields : [],
    });
    setSelectedId(id);
    setCreating(false);
    setNewName('');
    setNewSubject('');
    setNewBody('');
    setNewMappedFields([]);
  };

  const handleSendAndLog = async () => {
    if (!activeCampaign || !selectedContact) return;
    if (isDemoMode) {
      onRequireAuth?.('Live Email & WhatsApp Outreach');
      return;
    }
    const subject = renderTokens(activeCampaign.subject, selectedContact);
    const body = renderTokens(activeCampaign.body, selectedContact);
    await actions.sendTemplateToContact(activeCampaign, selectedContact, subject, body);
    const channelLabel =
      activeCampaign.kind === 'WhatsApp Template'
        ? 'WhatsApp message'
        : activeCampaign.kind === 'SMS Template'
          ? 'SMS message'
          : 'outreach email';
    setSendFeedback(
      `Logged ${channelLabel} to ${selectedContact.firstName} ${selectedContact.lastName}`
    );
    setTimeout(() => setSendFeedback(null), 3500);
  };

  const batchTargetContacts = useMemo(() => {
    if (batchScope === 'leads') {
      return contacts
        .filter(
          (c) =>
            c.lifecycleStage === 'Lead' ||
            c.lifecycleStage === 'MQL' ||
            c.lifecycleStage === 'SQL'
        )
        .slice(0, 500);
    }
    if (batchScope === 'custom') {
      const idSet = new Set(selectedBatchIds);
      return contacts.filter((c) => idSet.has(c.id)).slice(0, 500);
    }
    return contacts.slice(0, 500);
  }, [contacts, batchScope, selectedBatchIds]);

  const handleQueueBatchOutreach = async () => {
    if (!activeCampaign || !onEnqueueOutreachBatch || batchTargetContacts.length === 0) return;
    if (isDemoMode) {
      onRequireAuth?.('Live Email & WhatsApp Outreach');
      return;
    }
    const channel: 'Email' | 'WhatsApp' | 'SMS' =
      activeCampaign.kind === 'WhatsApp Template'
        ? 'WhatsApp'
        : activeCampaign.kind === 'SMS Template'
          ? 'SMS'
          : 'Email';
    setQueueingBatch(true);
    try {
      await onEnqueueOutreachBatch(
        {
          campaignId: activeCampaign.id,
          campaignName: activeCampaign.name,
          channel,
          subjectTemplate: activeCampaign.subject || activeCampaign.name,
          bodyTemplate: activeCampaign.body,
          recipients: batchTargetContacts.map((c) => ({
            contactId: c.id,
            firstName: c.firstName,
            lastName: c.lastName,
            email: c.email,
            phone: c.phone,
            companyName: c.companyName,
          })),
        },
        `${channel} batch: ${activeCampaign.name} (${batchTargetContacts.length})`
      );
      setSendFeedback(
        `Queued ${batchTargetContacts.length} ${channel} messages in the background queue.`
      );
      setTimeout(() => setSendFeedback(null), 4000);
    } catch (err) {
      setSendFeedback(
        err instanceof Error ? err.message : 'Unable to queue outreach batch.'
      );
    } finally {
      setQueueingBatch(false);
    }
  };

  const handleLeadFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign || !formFirst.trim() || !formLast.trim() || !formEmail.trim()) return;
    setFormSubmitting(true);
    try {
      const contactId = await actions.submitLeadForm(activeCampaign, {
        firstName: formFirst.trim(),
        lastName: formLast.trim(),
        email: formEmail.trim(),
        companyName: formCompany.trim(),
        phone: formPhone.trim(),
        notes: formNotes.trim(),
        customValues: formCustomValues,
      });
      setFormCreatedId(contactId);
      setFormFirst('');
      setFormLast('');
      setFormEmail('');
      setFormCompany('');
      setFormPhone('');
      setFormNotes('');
      setFormCustomValues({});
    } finally {
      setFormSubmitting(false);
    }
  };

  const toggleMappedField = async (fieldId: string) => {
    if (!activeCampaign) return;
    const current = activeCampaign.mappedCustomFieldIds || [];
    const next = current.includes(fieldId)
      ? current.filter((id) => id !== fieldId)
      : [...current, fieldId];
    await actions.updateCampaign(activeCampaign.id, { mappedCustomFieldIds: next });
  };

  const embedCode = activeCampaign
    ? `<form data-kestrel-form="${activeCampaign.id}" method="POST">\n  <input name="firstName" placeholder="First Name" required />\n  <input name="lastName" placeholder="Last Name" required />\n  <input name="email" type="email" placeholder="Work Email" required />\n  <input name="companyName" placeholder="Company" />\n${mappedFormFields
        .map((f) => `  <input name="custom_${f.id}" placeholder="${f.label}" />`)
        .join('\n')}${mappedFormFields.length > 0 ? '\n' : ''}  <button type="submit">Request Quote</button>\n</form>`
    : '';

  const cleanDigits = (phone: string) => phone.replace(/[^0-9]/g, '');

  const getLaunchHref = () => {
    if (!activeCampaign || !selectedContact) return null;
    const renderedBody = renderTokens(activeCampaign.body, selectedContact);
    const renderedSubject = renderTokens(activeCampaign.subject, selectedContact);
    if (activeCampaign.kind === 'WhatsApp Template') {
      return buildWhatsAppLaunchUrl({
        phone: selectedContact.phone,
        message: renderedBody,
        defaultCountryCode,
      });
    }
    const digits = cleanDigits(selectedContact.phone || '');
    if (activeCampaign.kind === 'SMS Template') {
      return digits ? `sms:${digits}?body=${encodeURIComponent(renderedBody)}` : null;
    }
    return `mailto:${selectedContact.email}?subject=${encodeURIComponent(
      renderedSubject
    )}&body=${encodeURIComponent(renderedBody)}`;
  };

  const launchHref = getLaunchHref();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left List */}
      <div className="lg:col-span-4 min-w-0 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              Omnichannel &amp; Lead Forms
            </h2>
            <p className="text-xs text-slate-500">Email, WhatsApp, SMS &amp; custom capture forms</p>
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {campaigns.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No templates or lead forms yet.
            </div>
          ) : (
            campaigns.map((camp) => {
              const isSelected = activeCampaign?.id === camp.id && !creating;
              const replyRate =
                camp.sentCount > 0 ? Math.round((camp.replyCount / camp.sentCount) * 100) : 0;
              return (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setSelectedId(camp.id);
                    setFormCreatedId(null);
                  }}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{camp.kind}</span>
                    <span
                      className={
                        camp.status === 'Active'
                          ? 'text-emerald-700 font-medium'
                          : 'text-slate-500'
                      }
                    >
                      {camp.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                    {camp.name}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>
                      {camp.kind === 'Lead Form'
                        ? `${camp.conversionCount} submissions`
                        : `${camp.sentCount} sent`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{replyRate}% response</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Workspace */}
      <div className="lg:col-span-8 min-w-0 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        {creating ? (
          <form onSubmit={handleCreateCampaign} className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900 font-display">
                New Outreach Asset
              </h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Asset Name *</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.title}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Post-Demo WhatsApp Ping"
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Channel / Type</label>
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as CampaignKind)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  {CAMPAIGN_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {newKind === 'Lead Form'
                  ? 'Form Headline'
                  : newKind === 'WhatsApp Template' || newKind === 'SMS Template'
                    ? 'Internal Activity Label'
                    : 'Email Subject'}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.campaignSubject}
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Supports {{first_name}} and {{company_name}}"
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {newKind === 'Lead Form' ? 'Form Description' : 'Message Body'}
              </label>
              <textarea
                rows={5}
                maxLength={FIELD_LIMITS.campaignBody}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Hi {{first_name}}, ..."
                className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            {newKind === 'Lead Form' && contactCustomFields.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  Map Custom Contact Fields onto this Form
                </span>
                <div className="flex flex-wrap gap-3">
                  {contactCustomFields.map((cf) => (
                    <label key={cf.id} className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={newMappedFields.includes(cf.id)}
                        onChange={(e) =>
                          setNewMappedFields((prev) =>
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
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Save Asset
              </button>
            </div>
          </form>
        ) : !activeCampaign ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Select or create an outreach template or lead capture form.
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{activeCampaign.kind}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeCampaign.sentCount} sent / views · {activeCampaign.conversionCount}{' '}
                    conversions
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-bold text-slate-900 font-display">
                  {activeCampaign.name}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={activeCampaign.status}
                  onChange={(e) =>
                    actions.updateCampaign(activeCampaign.id, {
                      status: e.target.value as CampaignStatus,
                    })
                  }
                  aria-label="Campaign status"
                  className="h-8 px-2.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  {CAMPAIGN_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => actions.deleteCampaign(activeCampaign.id)}
                  aria-label="Delete campaign"
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeCampaign.kind === 'Lead Form' ? (
              <div className="space-y-4">
                {contactCustomFields.length > 0 && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center gap-4">
                    <span className="text-xs font-semibold text-slate-700">
                      Mapped Custom Fields:
                    </span>
                    {contactCustomFields.map((cf) => {
                      const active = (activeCampaign.mappedCustomFieldIds || []).includes(cf.id);
                      return (
                        <label
                          key={cf.id}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleMappedField(cf.id)}
                          />
                          <span>{cf.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <form
                    onSubmit={handleLeadFormSubmit}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Inbound Form Simulator
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Creates Contact (with mapped custom fields), Company, and High-Priority Task.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="First Name *"
                        value={formFirst}
                        onChange={(e) => setFormFirst(e.target.value)}
                        className="h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg min-w-0"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Last Name *"
                        value={formLast}
                        onChange={(e) => setFormLast(e.target.value)}
                        className="h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg min-w-0"
                      />
                    </div>
                    <input
                      type="email"
                      required
                      placeholder="Work Email *"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Company Name"
                        value={formCompany}
                        onChange={(e) => setFormCompany(e.target.value)}
                        className="h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg min-w-0"
                      />
                      <input
                        type="text"
                        placeholder="Phone"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                        className="h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg min-w-0"
                      />
                    </div>

                    {mappedFormFields.map((cf) => (
                      <div key={cf.id}>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          {cf.label}
                        </label>
                        {cf.type === 'select' ? (
                          <select
                            value={formCustomValues[cf.id] || ''}
                            onChange={(e) =>
                              setFormCustomValues((prev) => ({ ...prev, [cf.id]: e.target.value }))
                            }
                            className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="">Select {cf.label}...</option>
                            {cf.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'}
                            value={formCustomValues[cf.id] || ''}
                            onChange={(e) =>
                              setFormCustomValues((prev) => ({ ...prev, [cf.id]: e.target.value }))
                            }
                            className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                          />
                        )}
                      </div>
                    ))}

                    <textarea
                      rows={3}
                      placeholder="Project scope or inquiry details..."
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      className="w-full p-3 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={formSubmitting}
                      className="w-full h-9 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg disabled:opacity-60 cursor-pointer"
                    >
                      {formSubmitting ? 'Capturing Lead...' : 'Test Submit Lead Form'}
                    </button>

                    {formCreatedId && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs text-emerald-800">
                        <span>Lead captured and follow-up task queued.</span>
                        <button
                          type="button"
                          onClick={() => onJumpToContact(formCreatedId)}
                          className="font-semibold underline cursor-pointer"
                        >
                          Open Contact
                        </button>
                      </div>
                    )}
                  </form>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">Website HTML Embed</h4>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(embedCode);
                          setCopiedEmbed(true);
                          setTimeout(() => setCopiedEmbed(false), 2000);
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedEmbed ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedEmbed ? 'Copied' : 'Copy HTML'}</span>
                      </button>
                    </div>
                    <pre className="p-4 bg-slate-900 text-slate-100 text-xs font-mono rounded-xl overflow-x-auto leading-relaxed">
                      {embedCode}
                    </pre>
                    <p className="text-xs text-slate-500">{activeCampaign.body}</p>
                  </div>
                </div>
              </div>
            ) : (
              /* Email / WhatsApp / SMS Template Preview & Send */
              <div className="space-y-5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      {activeCampaign.kind === 'WhatsApp Template' ||
                      activeCampaign.kind === 'SMS Template' ? (
                        <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                        Personalize for contact:
                      </span>
                      <select
                        value={selectedContact?.id || ''}
                        onChange={(e) => setTargetContactId(e.target.value)}
                        className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md w-full sm:w-auto max-w-full min-w-0"
                      >
                        {contacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.firstName} {c.lastName} ({c.companyName || c.email})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedContact && launchHref ? (
                      <a
                        href={isDemoMode ? '#demo-locked' : launchHref}
                        target={!isDemoMode && activeCampaign.kind === 'WhatsApp Template' ? '_blank' : undefined}
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (isDemoMode) {
                            e.preventDefault();
                            onRequireAuth?.('Live Email & WhatsApp Outreach');
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                      >
                        {activeCampaign.kind === 'WhatsApp Template'
                          ? 'Send via WhatsApp'
                          : activeCampaign.kind === 'SMS Template'
                            ? 'Open SMS App'
                            : 'Open Email Client'}
                      </a>
                    ) : (
                      selectedContact && (
                        <span className="px-3 py-1.5 text-xs text-slate-400 bg-white border border-slate-200 rounded-lg">
                          Add phone number on contact
                        </span>
                      )
                    )}
                    <button
                      type="button"
                      disabled={!selectedContact}
                      onClick={handleSendAndLog}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send &amp; Log to Timeline</span>
                    </button>
                  </div>
                </div>

                {sendFeedback && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
                    {sendFeedback}
                  </div>
                )}

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs flex items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-500">
                        {activeCampaign.kind === 'Email Template' ||
                        activeCampaign.kind === 'Sequence'
                          ? 'Subject: '
                          : 'Channel Preview: '}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {renderTokens(activeCampaign.subject, selectedContact) || activeCampaign.kind}
                      </span>
                    </div>
                    {selectedContact?.phone &&
                      (activeCampaign.kind === 'WhatsApp Template' ||
                        activeCampaign.kind === 'SMS Template') && (
                        <span className="font-mono tabular-nums text-slate-500">
                          To: {selectedContact.phone}
                        </span>
                      )}
                  </div>
                  <div className="p-5 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                    {renderTokens(activeCampaign.body, selectedContact)}
                  </div>
                </div>

                {onEnqueueOutreachBatch && (
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/80 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                        <div>
                          <h4 className="text-xs font-semibold text-slate-900">
                            Async Batch Outreach Queue
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Process and log up to 500 personalized messages asynchronously in the background.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="campaigns-queue-batch-outreach"
                        disabled={queueingBatch || batchTargetContacts.length === 0}
                        onClick={() => void handleQueueBatchOutreach()}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>
                          {queueingBatch
                            ? 'Queueing...'
                            : `Queue Batch (${batchTargetContacts.length} contacts)`}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setBatchScope('all')}
                        className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                          batchScope === 'all'
                            ? 'bg-white border-blue-600 text-blue-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        All Contacts ({Math.min(contacts.length, 500)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchScope('leads')}
                        className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                          batchScope === 'leads'
                            ? 'bg-white border-blue-600 text-blue-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Leads &amp; Qualified Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchScope('custom')}
                        className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                          batchScope === 'custom'
                            ? 'bg-white border-blue-600 text-blue-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Select Contacts ({selectedBatchIds.length})
                      </button>
                    </div>

                    {batchScope === 'custom' && (
                      <div className="max-h-36 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                        {contacts.slice(0, 100).map((c) => {
                          const checked = selectedBatchIds.includes(c.id);
                          return (
                            <label
                              key={c.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedBatchIds((prev) =>
                                      checked
                                        ? prev.filter((id) => id !== c.id)
                                        : [...prev, c.id]
                                    )
                                  }
                                  className="rounded border-slate-300"
                                />
                                <span className="font-medium text-slate-800 truncate">
                                  {c.firstName} {c.lastName}
                                </span>
                              </span>
                              <span className="text-slate-500 truncate">{c.email}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
