/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  MessageCircle,
  Send,
  Paperclip,
  Image as ImageIcon,
  Film,
  FileText,
  X,
  Check,
  CheckCircle2,
  Users,
  Search,
  Copy,
  Share2,
  Download,
  Sparkles,
  Award,
  Clock,
  ChevronRight,
  SkipForward,
  RotateCcw,
  Trash2,
  BookmarkPlus,
  Info
} from 'lucide-react';
import { Customer, BusinessSettings } from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import { posAudio } from '../../utils/audio';

interface WhatsAppBroadcastProps {
  customers: Customer[];
  settings: BusinessSettings;
}

interface AttachedMedia {
  id: string;
  file: File;
  name: string;
  size: number;
  kind: 'image' | 'video' | 'file';
  previewUrl?: string;
}

interface SavedTemplate {
  id: string;
  title: string;
  body: string;
}

interface CampaignRecord {
  id: string;
  date: string;
  message: string;
  totalTargets: number;
  sentCount: number;
  attachments: string[];
}

const TEMPLATES_STORAGE_KEY = 'dulcian_wa_custom_templates_v1';
const CAMPAIGNS_STORAGE_KEY = 'dulcian_wa_campaigns_v1';

const DEFAULT_TEMPLATES: SavedTemplate[] = [
  {
    id: 'tpl-offer',
    title: 'Special Offer',
    body: 'Hi {name}! 🎉 Sweet cravings? Enjoy a special offer today at {shop}! Show this message at the counter to claim your treat. See you soon! 🧇✨'
  },
  {
    id: 'tpl-new-menu',
    title: 'New Menu Launch',
    body: 'Hi {name}! 🍓 We just launched delicious new items at {shop}! Drop by today or order takeaway to try them first.'
  },
  {
    id: 'tpl-loyalty',
    title: 'Royalty Points',
    body: 'Hi {name}! ⭐ You have {points} Royalty Points waiting at {shop} (worth ₹{points} off!). Redeem them on your next visit!'
  },
  {
    id: 'tpl-udhar',
    title: 'Payment Reminder',
    body: 'Hi {name}, friendly reminder from {shop} regarding your pending balance of {balance}. You can settle via UPI or at the counter anytime. Thank you!'
  },
  {
    id: 'tpl-festival',
    title: 'Festival Greeting',
    body: 'Warm wishes from {shop}, {name}! 🎊 Celebrate with our freshly made waffles, bowls & snacks. We are open and ready to serve you!'
  }
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizeWhatsAppPhone(rawPhone: string, countryCode: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  const cc = countryCode.replace(/\D/g, '') || '91';
  if (digits.length === 10) {
    return `${cc}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${cc}${digits.slice(1)}`;
  }
  return digits;
}

function renderPersonalizedMessage(
  template: string,
  customer: Customer | null,
  settings: BusinessSettings
): string {
  const name = customer?.name?.trim() || 'Valued Guest';
  const points = Number(customer?.loyaltyPoints || 0).toFixed(0);
  const balance = formatCurrency(customer?.balance || 0, settings.currency);
  const shop = settings.businessName || 'DULCIAN';
  const phone = customer?.phone || '';

  return template
    .replace(/\{name\}/gi, name)
    .replace(/\{shop\}/gi, shop)
    .replace(/\{points\}/gi, points)
    .replace(/\{balance\}/gi, balance)
    .replace(/\{phone\}/gi, phone);
}

function buildWhatsAppUrl(phoneWithCC: string, text: string): string {
  const encoded = encodeURIComponent(text);
  return `https://wa.me/${phoneWithCC}?text=${encoded}`;
}

export const WhatsAppBroadcast: React.FC<WhatsAppBroadcastProps> = ({ customers, settings }) => {
  const [countryCode, setCountryCode] = useState<string>('91');
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'loyalty' | 'credit' | 'top'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [hasInitializedSelection, setHasInitializedSelection] = useState<boolean>(false);

  const [message, setMessage] = useState<string>(DEFAULT_TEMPLATES[0].body);
  const [attachments, setAttachments] = useState<AttachedMedia[]>([]);
  const [customTemplates, setCustomTemplates] = useState<SavedTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedTemplate[]) : [];
    } catch {
      return [];
    }
  });
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>(() => {
    try {
      const raw = localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CampaignRecord[]) : [];
    } catch {
      return [];
    }
  });

  // Active rapid queue state
  const [queueActive, setQueueActive] = useState<boolean>(false);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [savingTemplate, setSavingTemplate] = useState<boolean>(false);
  const [newTemplateName, setNewTemplateName] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Customers with valid phone numbers
  const validCustomers = useMemo(() => {
    return customers.filter((c) => normalizeWhatsAppPhone(c.phone, countryCode).length >= 10);
  }, [customers, countryCode]);

  // Select all registered customers automatically on first load
  useEffect(() => {
    if (!hasInitializedSelection && validCustomers.length > 0) {
      setSelectedIds(new Set(validCustomers.map((c) => c.id)));
      setHasInitializedSelection(true);
    }
  }, [validCustomers, hasInitializedSelection]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      attachments.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
    };
  }, [attachments]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...validCustomers];
    if (audienceFilter === 'loyalty') {
      list = list.filter((c) => (c.loyaltyPoints || 0) > 0);
    } else if (audienceFilter === 'credit') {
      list = list.filter((c) => (c.balance || 0) > 0);
    } else if (audienceFilter === 'top') {
      list.sort((a, b) => (b.totalSpend || 0) - (a.totalSpend || 0));
    }

    if (q) {
      list = list.filter(
        (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      );
    }
    return list;
  }, [validCustomers, audienceFilter, searchQuery]);

  const selectedCustomers = useMemo(() => {
    return validCustomers.filter((c) => selectedIds.has(c.id));
  }, [validCustomers, selectedIds]);

  const previewCustomer = selectedCustomers[0] || validCustomers[0] || null;
  const previewMessage = useMemo(
    () => renderPersonalizedMessage(message, previewCustomer, settings),
    [message, previewCustomer, settings]
  );

  const currentQueueCustomer = queueActive ? selectedCustomers[queueIndex] || null : null;
  const currentQueueMessage = useMemo(() => {
    if (!currentQueueCustomer) return '';
    return renderPersonalizedMessage(message, currentQueueCustomer, settings);
  }, [currentQueueCustomer, message, settings]);

  const currentQueuePhone = currentQueueCustomer
    ? normalizeWhatsAppPhone(currentQueueCustomer.phone, countryCode)
    : '';

  const showBanner = (type: 'success' | 'info' | 'warning', text: string) => {
    setStatusBanner({ type, text });
  };

  const toggleCustomer = (id: string) => {
    posAudio.playClick();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    posAudio.playClick();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredCustomers.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const selectOnlyVisible = () => {
    posAudio.playClick();
    setSelectedIds(new Set(filteredCustomers.map((c) => c.id)));
  };

  const clearSelection = () => {
    posAudio.playClick();
    setSelectedIds(new Set());
    setQueueActive(false);
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const added: AttachedMedia[] = [];
    Array.from(fileList).forEach((file) => {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      added.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        size: file.size,
        kind: isImage ? 'image' : isVideo ? 'video' : 'file',
        previewUrl: isImage || isVideo ? URL.createObjectURL(file) : undefined
      });
    });

    setAttachments((prev) => [...prev, ...added]);
    posAudio.playClick();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (id: string) => {
    posAudio.playClick();
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const insertPlaceholder = (token: string) => {
    posAudio.playClick();
    setMessage((prev) => (prev.endsWith(' ') || prev.length === 0 ? `${prev}${token}` : `${prev} ${token}`));
  };

  const handleCopyMessage = async (textToCopy: string = previewMessage) => {
    posAudio.playClick();
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      showBanner('warning', 'Could not access clipboard. You can select and copy the message directly.');
    }
  };

  const handleSaveCustomTemplate = () => {
    const title = newTemplateName.trim();
    if (!title || !message.trim()) return;
    const next: SavedTemplate[] = [
      { id: `tpl-custom-${Date.now()}`, title, body: message.trim() },
      ...customTemplates
    ].slice(0, 12);
    setCustomTemplates(next);
    try {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    setNewTemplateName('');
    setSavingTemplate(false);
    posAudio.playCheckoutSuccess();
    showBanner('success', `Saved template "${title}" for quick reuse.`);
  };

  const deleteCustomTemplate = (id: string) => {
    posAudio.playClick();
    const next = customTemplates.filter((t) => t.id !== id);
    setCustomTemplates(next);
    try {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const recordCampaign = (sentCount: number) => {
    const rec: CampaignRecord = {
      id: `camp-${Date.now()}`,
      date: new Date().toISOString(),
      message: message.trim(),
      totalTargets: selectedCustomers.length,
      sentCount,
      attachments: attachments.map((a) => a.name)
    };
    const next = [rec, ...campaigns].slice(0, 20);
    setCampaigns(next);
    try {
      localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  // Native OS Share (shares Images, Videos, PDFs + Message directly into WhatsApp!)
  const handleNativeShare = async (customText?: string) => {
    posAudio.playClick();
    const shareText = (customText ?? previewMessage).trim();
    const files = attachments.map((a) => a.file);

    // Always copy text first so user can paste caption if WhatsApp drops text on multi-file share
    if (shareText) {
      try {
        await navigator.clipboard.writeText(shareText);
      } catch {
        // Ignore clipboard errors
      }
    }

    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };

    if (typeof navigator !== 'undefined' && typeof nav.share === 'function') {
      try {
        if (files.length > 0 && typeof nav.canShare === 'function' && nav.canShare({ files })) {
          await nav.share({
            title: `${settings.businessName || 'DULCIAN'} Offer`,
            text: shareText,
            files
          });
          showBanner(
            'success',
            'Shared to your device share sheet! Select WhatsApp and pick your customers or Broadcast List. (Message text is also copied to clipboard.)'
          );
          recordCampaign(selectedCustomers.length);
          return;
        }
        await nav.share({
          title: `${settings.businessName || 'DULCIAN'} Offer`,
          text: shareText
        });
        showBanner('success', 'Shared! Pick WhatsApp and choose your customers or Broadcast List.');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    // Desktop fallback when Web Share with files is unsupported
    showBanner(
      'info',
      files.length > 0
        ? 'Message copied to clipboard! On desktop browsers, open WhatsApp Web or use Rapid Send Queue below, then drag & drop your attached media files into the chat.'
        : 'Message copied to clipboard! Use the Rapid Send Queue below to open each customer in WhatsApp.'
    );
  };

  // Export selected customers as a .vcf vCard file for 1-tap import into Phone Contacts -> WhatsApp Broadcast List
  const handleExportVCard = () => {
    posAudio.playClick();
    const list = selectedCustomers.length > 0 ? selectedCustomers : validCustomers;
    if (list.length === 0) {
      showBanner('warning', 'No registered customers with phone numbers to export.');
      return;
    }

    const shopPrefix = (settings.businessName || 'DULCIAN').replace(/[^\w\s-]/g, '').trim() || 'DULCIAN';
    const vcfLines = list.map((c) => {
      const normalized = `+${normalizeWhatsAppPhone(c.phone, countryCode)}`;
      const safeName = `${shopPrefix} - ${c.name.trim() || 'Customer'}`.replace(/[;\n\r]/g, ' ');
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${safeName}`,
        `TEL;TYPE=CELL:${normalized}`,
        `NOTE:Registered ${shopPrefix} POS Customer`,
        'END:VCARD'
      ].join('\r\n');
    });

    const blob = new Blob([vcfLines.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dulcian_whatsapp_customers_${list.length}.vcf`;
    link.click();
    URL.revokeObjectURL(url);

    showBanner(
      'success',
      `Downloaded ${list.length} customer contacts (.vcf). Open this file on your phone to import all customers, then create a WhatsApp Broadcast List to send 1 image/video/file to everyone at once!`
    );
  };

  const handleStartQueue = () => {
    if (selectedCustomers.length === 0) {
      showBanner('warning', 'Select at least 1 registered customer first.');
      return;
    }
    if (!message.trim() && attachments.length === 0) {
      showBanner('warning', 'Type a message or attach a file before starting broadcast.');
      return;
    }
    posAudio.playClick();
    setSentIds(new Set());
    setQueueIndex(0);
    setQueueActive(true);
    setStatusBanner(null);
  };

  const handleMarkSentAndAdvance = (customerId: string) => {
    posAudio.playClick();
    const nextSent = new Set(sentIds);
    nextSent.add(customerId);
    setSentIds(nextSent);

    // Move to next unsent customer automatically
    if (queueIndex + 1 < selectedCustomers.length) {
      setQueueIndex(queueIndex + 1);
    } else {
      recordCampaign(nextSent.size);
      setQueueActive(false);
      posAudio.playCheckoutSuccess();
      showBanner(
        'success',
        `Broadcast queue complete! Opened WhatsApp for ${nextSent.size} of ${selectedCustomers.length} customers.`
      );
    }
  };

  const handleSkipQueueCustomer = () => {
    posAudio.playClick();
    if (queueIndex + 1 < selectedCustomers.length) {
      setQueueIndex(queueIndex + 1);
    } else {
      recordCampaign(sentIds.size);
      setQueueActive(false);
      showBanner('info', `Queue finished (${sentIds.size} sent).`);
    }
  };

  const loyaltyCount = useMemo(
    () => validCustomers.filter((c) => (c.loyaltyPoints || 0) > 0).length,
    [validCustomers]
  );
  const creditCount = useMemo(
    () => validCustomers.filter((c) => (c.balance || 0) > 0).length,
    [validCustomers]
  );

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#22A06B] shrink-0">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
                WhatsApp Broadcast
              </h1>
              <span className="text-xs bg-emerald-50 text-[#22A06B] font-bold px-2.5 py-0.5 rounded-full border border-emerald-200">
                {validCustomers.length} Registered Customers
              </span>
            </div>
            <p className="text-xs text-[#718096]">
              Send offers, images, videos, menus, and reminders to all registered DULCIAN customers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Country Code Selector */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] text-xs">
            <span className="font-bold text-[#718096]">Code:</span>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              aria-label="Default WhatsApp country code"
              className="bg-transparent font-mono-numbers font-bold text-[#18324A] focus:outline-none cursor-pointer"
            >
              <option value="91">+91 (India)</option>
              <option value="1">+1 (US/CA)</option>
              <option value="44">+44 (UK)</option>
              <option value="971">+971 (UAE)</option>
              <option value="61">+61 (AU)</option>
            </select>
          </div>

          {/* Export Contacts for Official WhatsApp Broadcast List */}
          <button
            type="button"
            onClick={handleExportVCard}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[#18324A] font-bold text-xs cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 text-[#55B5F0]" />
            <span>Export Contacts (.vcf)</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-start justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusBanner.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-[#F2F9FF] border-[#78C7F7] text-[#18324A]'
          }`}
        >
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Dismiss message"
            className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Rapid Send Queue Card */}
      {queueActive && currentQueueCustomer && (
        <div className="bg-white border-2 border-[#22A06B] rounded-2xl p-5 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#22A06B] text-white flex items-center justify-center font-mono-numbers font-extrabold text-sm">
                {queueIndex + 1}
              </div>
              <div>
                <h2 className="font-display font-extrabold text-base text-[#18324A]">
                  Rapid Send Queue — Customer {queueIndex + 1} of {selectedCustomers.length}
                </h2>
                <p className="text-xs text-[#718096]">
                  {sentIds.size} sent · Tap &ldquo;Open WhatsApp &amp; Send&rdquo; to launch this customer&apos;s chat and advance automatically
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                recordCampaign(sentIds.size);
                setQueueActive(false);
              }}
              className="px-3 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-xs font-bold text-[#18324A] cursor-pointer"
            >
              Finish Queue
            </button>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2 rounded-full bg-[#F2F9FF] overflow-hidden border border-[#D9EDFC]">
            <div
              className="h-full bg-[#22A06B] transition-all duration-300"
              style={{
                width: `${Math.round(((queueIndex + 1) / Math.max(1, selectedCustomers.length)) * 100)}%`
              }}
            />
          </div>

          {/* Current Customer Box */}
          <div className="p-4 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display font-extrabold text-base text-[#18324A]">
                  {currentQueueCustomer.name}
                </span>
                <span className="font-mono-numbers text-xs font-bold text-[#55B5F0] bg-white px-2 py-0.5 rounded-md border border-[#D9EDFC]">
                  +{currentQueuePhone}
                </span>
              </div>
              <p className="text-xs text-[#4A5568] whitespace-pre-wrap bg-white p-3 rounded-xl border border-[#D9EDFC]">
                {currentQueueMessage || '(No text message — media attachment only)'}
              </p>
              {attachments.length > 0 && (
                <p className="text-[11px] text-[#718096]">
                  Attached files ready: <strong className="text-[#18324A]">{attachments.map((a) => a.name).join(', ')}</strong> — tap &ldquo;Share Files&rdquo; to attach them via your phone share sheet.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {attachments.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare(currentQueueMessage)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#78C7F7] bg-white hover:bg-[#E1F3FF] text-[#18324A] font-bold text-xs cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#55B5F0]" />
                  <span>Share Files</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSkipQueueCustomer}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F8FCFF] text-[#718096] font-bold text-xs cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                <span>Skip</span>
              </button>

              <a
                href={buildWhatsAppUrl(currentQueuePhone, currentQueueMessage)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleMarkSentAndAdvance(currentQueueCustomer.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#22A06B] hover:bg-[#1b8357] text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Open WhatsApp &amp; Next</span>
                <ChevronRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Customer Audience Picker */}
        <div className="lg:col-span-5 bg-white border border-[#D9EDFC] rounded-2xl shadow-xs flex flex-col overflow-hidden max-h-[760px]">
          <div className="p-4 border-b border-[#D9EDFC] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#55B5F0]" />
                <h2 className="font-display font-bold text-base text-[#18324A]">
                  1. Select Customers
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#B9E3FF]/40 border border-[#78C7F7]/70 text-xs font-extrabold text-[#18324A] font-mono-numbers">
                {selectedCustomers.length} / {validCustomers.length} Selected
              </span>
            </div>

            {/* Segment Filter Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
              {(
                [
                  { id: 'all', label: `All (${validCustomers.length})` },
                  { id: 'loyalty', label: `Points (${loyaltyCount})` },
                  { id: 'credit', label: `Udhar (${creditCount})` },
                  { id: 'top', label: 'Top VIP' }
                ] as const
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setAudienceFilter(seg.id);
                  }}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                    audienceFilter === seg.id
                      ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                      : 'text-[#718096] hover:text-[#18324A]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* Search & Bulk Select */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customer name or phone..."
                  className="w-full pl-8 pr-7 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs text-[#18324A]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#18324A] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={audienceFilter === 'all' ? selectAllVisible : selectOnlyVisible}
                className="px-2.5 py-2 rounded-xl border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[11px] font-bold text-[#18324A] cursor-pointer whitespace-nowrap"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="px-2.5 py-2 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[11px] font-bold text-[#718096] cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Customer Checkbox List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#D9EDFC]/60">
            {filteredCustomers.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#718096]">
                {validCustomers.length === 0
                  ? 'No registered customers with phone numbers yet. Add customers during billing or in the Customers tab.'
                  : 'No customers match this filter.'}
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const checked = selectedIds.has(cust.id);
                const isSent = sentIds.has(cust.id);
                const normalized = normalizeWhatsAppPhone(cust.phone, countryCode);
                const directUrl = buildWhatsAppUrl(
                  normalized,
                  renderPersonalizedMessage(message, cust, settings)
                );

                return (
                  <div
                    key={cust.id}
                    className={`px-4 py-3 flex items-center justify-between gap-2.5 transition-colors ${
                      checked ? 'bg-[#F2F9FF]/60' : 'bg-white hover:bg-[#F8FCFF]'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCustomer(cust.id)}
                        className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-[#18324A] truncate">
                            {cust.name}
                          </span>
                          {isSent && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#22A06B] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Sent
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[#718096]">
                          <span className="font-mono-numbers">+{normalized}</span>
                          {(cust.loyaltyPoints || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#22A06B]">
                              <Award className="w-2.5 h-2.5" />
                              {(cust.loyaltyPoints || 0).toFixed(0)} pts
                            </span>
                          )}
                          {(cust.balance || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#E85D5D]">
                              <Clock className="w-2.5 h-2.5" />
                              Due {formatCurrency(cust.balance, settings.currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    {/* Individual Quick Send */}
                    <a
                      href={directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        posAudio.playClick();
                        setSentIds((prev) => new Set(prev).add(cust.id));
                      }}
                      title={`Send WhatsApp to ${cust.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[#22A06B] font-bold text-[11px] shrink-0 transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      <span>Send</span>
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Message, Media & Broadcast Actions */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#55B5F0]" />
                <h2 className="font-display font-bold text-base text-[#18324A]">
                  2. Compose Message &amp; Attach Media
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyMessage()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[#18324A] font-bold text-[11px] cursor-pointer"
                >
                  {copiedText ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#22A06B]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#55B5F0]" />
                      <span>Copy Text</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setSavingTemplate((p) => !p);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-[11px] cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#55B5F0]" />
                  <span>Save Template</span>
                </button>
              </div>
            </div>

            {savingTemplate && (
              <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#78C7F7] flex items-center gap-2">
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="Template name (e.g. Weekend Waffle Deal)"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#55B5F0]"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomTemplate}
                  className="px-3 py-1.5 rounded-lg bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs cursor-pointer"
                >
                  Save
                </button>
              </div>
            )}

            {/* Quick Templates Strip */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#718096] block">Quick Templates:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[...customTemplates, ...DEFAULT_TEMPLATES].map((tpl) => {
                  const isCustom = tpl.id.startsWith('tpl-custom-');
                  return (
                    <div key={tpl.id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          posAudio.playClick();
                          setMessage(tpl.body);
                        }}
                        className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                          isCustom
                            ? 'rounded-l-lg bg-[#B9E3FF]/35 border-[#78C7F7] text-[#18324A] hover:bg-[#B9E3FF]/60'
                            : 'rounded-lg bg-[#F2F9FF] border-[#D9EDFC] text-[#18324A] hover:border-[#78C7F7]'
                        }`}
                      >
                        {tpl.title}
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => deleteCustomTemplate(tpl.id)}
                          aria-label={`Delete ${tpl.title}`}
                          className="px-1.5 py-1 rounded-r-lg border border-l-0 border-[#78C7F7] bg-white hover:bg-red-50 text-[#718096] hover:text-[#E85D5D] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Textarea + Personalization Chips */}
            <div className="space-y-2">
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your WhatsApp offer, announcement, or reminder here..."
                className="w-full p-3.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF]/50 focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs text-[#18324A] leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[#718096] font-semibold">Insert:</span>
                  {['{name}', '{shop}', '{points}', '{balance}'].map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => insertPlaceholder(token)}
                      className="px-2 py-0.5 rounded-md bg-[#F2F9FF] border border-[#D9EDFC] hover:border-[#78C7F7] font-mono-numbers font-bold text-[#55B5F0] cursor-pointer"
                    >
                      {token}
                    </button>
                  ))}
                </div>
                <span className="text-[#718096] font-mono-numbers">{message.length} chars</span>
              </div>
            </div>

            {/* Media & File Attachments (Images, Videos, PDFs, Documents) */}
            <div className="p-4 rounded-xl bg-[#F2F9FF]/70 border border-dashed border-[#78C7F7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-xs text-[#18324A] block">
                    Attach Images, Videos, Menus or Files
                  </span>
                  <span className="text-[11px] text-[#718096]">
                    Supports photos (JPG/PNG), promo videos (MP4/MOV), PDF menus &amp; any document
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                  onChange={handleFilesSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#E1F3FF] border border-[#78C7F7] text-[#18324A] font-bold text-xs cursor-pointer shadow-2xs"
                >
                  <Paperclip className="w-4 h-4 text-[#55B5F0]" />
                  <span>Add Image / Video / File</span>
                </button>
              </div>

              {attachments.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#D9EDFC]"
                    >
                      {att.kind === 'image' && att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="w-12 h-12 rounded-lg object-cover border border-[#D9EDFC] shrink-0"
                        />
                      ) : att.kind === 'video' ? (
                        <div className="w-12 h-12 rounded-lg bg-[#F2F9FF] border border-[#78C7F7] flex items-center justify-center text-[#55B5F0] shrink-0">
                          <Film className="w-5 h-5" />
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-[#F2F9FF] border border-[#D9EDFC] flex items-center justify-center text-[#55B5F0] shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-xs text-[#18324A] truncate">{att.name}</p>
                        <div className="flex items-center gap-1.5 text-[10px] text-[#718096]">
                          {att.kind === 'image' ? (
                            <ImageIcon className="w-3 h-3 text-[#55B5F0]" />
                          ) : att.kind === 'video' ? (
                            <Film className="w-3 h-3 text-[#55B5F0]" />
                          ) : (
                            <FileText className="w-3 h-3 text-[#55B5F0]" />
                          )}
                          <span className="uppercase font-semibold">{att.kind}</span>
                          <span>·</span>
                          <span className="font-mono-numbers">{formatFileSize(att.size)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        aria-label={`Remove ${att.name}`}
                        className="p-1.5 rounded-lg text-[#718096] hover:text-[#E85D5D] hover:bg-red-50 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Preview Bubble */}
            {previewMessage.trim() && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#22A06B]">
                  Live Preview ({previewCustomer ? previewCustomer.name : 'Sample Customer'})
                </span>
                <p className="text-xs text-[#18324A] whitespace-pre-wrap leading-relaxed">
                  {previewMessage}
                </p>
              </div>
            )}

            {/* Primary Broadcast Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleStartQueue}
                disabled={selectedCustomers.length === 0}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#22A06B] hover:bg-[#1b8357] text-white font-bold text-xs shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
              >
                <Send className="w-4 h-4" />
                <span>
                  Start Rapid Send Queue ({selectedCustomers.length}{' '}
                  {selectedCustomers.length === 1 ? 'Customer' : 'Customers'})
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleNativeShare()}
                disabled={!message.trim() && attachments.length === 0}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
              >
                <Share2 className="w-4 h-4" />
                <span>
                  {attachments.length > 0
                    ? `Share ${attachments.length} Media + Text to WhatsApp`
                    : 'Share Message to WhatsApp Broadcast'}
                </span>
              </button>
            </div>

            {/* Honest WhatsApp How-To Note */}
            <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] text-[11px] text-[#4A5568] leading-relaxed">
              <strong className="text-[#18324A]">How to send videos, images &amp; files to everyone at once:</strong>{' '}
              WhatsApp does not let external apps silently auto-send messages from a personal number. Tap{' '}
              <strong className="text-[#18324A]">Export Contacts (.vcf)</strong> once to save all registered customers to your phone and create a{' '}
              <strong className="text-[#18324A]">WhatsApp Broadcast List</strong> (up to 256 customers at once), then use{' '}
              <strong className="text-[#18324A]">Share Media + Text</strong> to send images, videos, or PDFs to the whole list in one tap — or use{' '}
              <strong className="text-[#18324A]">Rapid Send Queue</strong> for personalized customer-by-customer messages.
            </div>
          </div>

          {/* Recent Broadcast History */}
          {campaigns.length > 0 && (
            <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-[#18324A]">
                  Recent Broadcast History
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setCampaigns([]);
                    try {
                      localStorage.removeItem(CAMPAIGNS_STORAGE_KEY);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="text-[11px] font-bold text-[#718096] hover:text-[#E85D5D] cursor-pointer"
                >
                  Clear History
                </button>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {campaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="p-3 rounded-xl bg-[#F2F9FF]/60 border border-[#D9EDFC] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-bold text-[#22A06B]">
                          {camp.sentCount}/{camp.totalTargets} sent
                        </span>
                        <span className="text-[#718096]">
                          {new Date(camp.date).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                        {camp.attachments.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-white border border-[#D9EDFC] text-[10px] font-semibold text-[#55B5F0]">
                            {camp.attachments.length} file{camp.attachments.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#18324A] line-clamp-2">{camp.message}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          posAudio.playClick();
                          setMessage(camp.message);
                        }}
                        title="Reuse this message"
                        className="p-1.5 rounded-lg border border-[#D9EDFC] bg-white hover:bg-[#E1F3FF] text-[#55B5F0] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          posAudio.playClick();
                          const next = campaigns.filter((c) => c.id !== camp.id);
                          setCampaigns(next);
                          try {
                            localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(next));
                          } catch {
                            // Ignore
                          }
                        }}
                        title="Delete log"
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#E85D5D] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
