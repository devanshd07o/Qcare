import React, { useState } from 'react';
import { CheckCircle2, Mail, Send, X, Building2 } from 'lucide-react';
import { contactApi } from '../../api/client';

/**
 * Hospital Onboarding Contact Form & Modal
 * Adapted from:
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Forms\ahkamboh_dangerous-badger-27.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Inputs\EcheverriaJesus_sour-quail-63.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\hyperui\public\examples\marketing\contact-forms\1.html (MIT)
 * Re-themed to QCare CSS tokens (--bg-surface, --border-subtle, --accent-primary, --text-primary).
 */

interface ContactHospitalFormProps {
  lang?: 'en' | 'hi';
  onSuccess?: (receipt: { id: string; hospitalName: string; email: string }) => void;
}

export const ContactHospitalForm: React.FC<ContactHospitalFormProps> = ({ lang = 'en', onSuccess }) => {
  const [hospitalName, setHospitalName] = useState('');
  const [city, setCity] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    id: string;
    hospitalName: string;
    email: string;
    offlineMailto?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanHospital = hospitalName.trim();
    const cleanContact = contactName.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();

    if (cleanHospital.length < 2) {
      setError(lang === 'hi' ? 'कृपया अस्पताल या क्लिनिक का पूरा नाम लिखें।' : 'Enter your hospital or clinic name.');
      return;
    }
    if (cleanContact.length < 2) {
      setError(lang === 'hi' ? 'कृपया संपर्क व्यक्ति का नाम लिखें।' : 'Enter the primary contact name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(lang === 'hi' ? 'कृपया मान्य कार्य ईमेल दर्ज करें।' : 'Enter a valid official email address.');
      return;
    }
    if (cleanMessage.length < 5) {
      setError(lang === 'hi' ? 'कृपया अपनी OPD और लैब आवश्यकता संक्षेप में लिखें।' : 'Briefly describe your OPD counters and lab setup needs.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await contactApi.submitInquiry({
        hospitalName: cleanHospital,
        city: city.trim(),
        contactName: cleanContact,
        email: cleanEmail,
        phone: phone.trim(),
        message: cleanMessage,
      });
      setSubmittedReceipt({
        id: res.id,
        hospitalName: res.hospitalName,
        email: res.email,
      });
      onSuccess?.({ id: res.id, hospitalName: res.hospitalName, email: res.email });
    } catch (err) {
      const subject = encodeURIComponent(`QCare Hospital Onboarding: ${cleanHospital}`);
      const body = encodeURIComponent(
        `Hospital / Clinic: ${cleanHospital}\nCity: ${city.trim() || '-'}\nContact Person: ${cleanContact}\nPhone: ${phone.trim() || '-'}\nReply Email: ${cleanEmail}\n\nDetails:\n${cleanMessage}`
      );
      const errMsg = err instanceof Error ? err.message : '';
      // If static frontend host has no backend API attached, offer direct mailto composition
      if (/non-JSON|Failed to fetch|NetworkError|404/i.test(errMsg)) {
        setSubmittedReceipt({
          id: 'MAILTO-DRAFT',
          hospitalName: cleanHospital,
          email: cleanEmail,
          offlineMailto: `mailto:onboarding@qcare.in?subject=${subject}&body=${body}`,
        });
      } else {
        setError(errMsg || 'Unable to submit inquiry right now. Please email onboarding@qcare.in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmittedReceipt(null);
    setHospitalName('');
    setCity('');
    setContactName('');
    setEmail('');
    setPhone('');
    setMessage('');
    setError('');
  };

  if (submittedReceipt) {
    return (
      <div className="rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-[var(--status-success)] shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0">
            <h4 className="text-base font-bold text-[var(--text-primary)]">
              {submittedReceipt.offlineMailto
                ? (lang === 'hi' ? 'ईमेल ड्राफ्ट तैयार है' : 'Email draft ready to send')
                : (lang === 'hi' ? 'ऑनबोर्डिंग अनुरोध प्राप्त हुआ' : 'Hospital onboarding request logged')}
            </h4>
            <p className="text-sm text-[var(--status-neutral)] leading-relaxed">
              {submittedReceipt.offlineMailto
                ? (lang === 'hi'
                    ? 'यह डेमो प्रीव्यू बिना लाइव API के चल रहा है — नीचे क्लिक करके सीधे QCare टीम को ईमेल भेजें।'
                    : 'Direct email dispatch is ready for your hospital team.')
                : (lang === 'hi'
                    ? `${submittedReceipt.hospitalName} के लिए संदर्भ ID दर्ज हो गई है। हमारी टीम ${submittedReceipt.email} पर संपर्क करेगी।`
                    : `Logged for ${submittedReceipt.hospitalName}. Our onboarding team will follow up at ${submittedReceipt.email} to provision hospital rooms and staff codes.`)}
            </p>
            {!submittedReceipt.offlineMailto && (
              <p className="text-xs font-semibold text-[var(--status-success)] tabular-nums pt-1">
                Ref ID: {submittedReceipt.id}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {submittedReceipt.offlineMailto && (
            <a
              href={submittedReceipt.offlineMailto}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors duration-150"
            >
              <Mail className="w-4 h-4" />
              <span>{lang === 'hi' ? 'ईमेल ऐप खोलें (onboarding@qcare.in)' : 'Send via Email App (onboarding@qcare.in)'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={resetForm}
            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-sm font-semibold text-[var(--text-primary)] cursor-pointer transition-colors duration-150"
          >
            {lang === 'hi' ? 'नया संदेश भेजें' : 'Submit another inquiry'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4 shadow-xs"
      noValidate
    >
      {error && (
        <div className="p-3 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] text-xs font-medium text-[var(--danger)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="min-w-0">
          <label htmlFor="contact-hospital-name" className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
            {lang === 'hi' ? 'अस्पताल / क्लिनिक नाम *' : 'Hospital or Clinic Name *'}
          </label>
          <input
            id="contact-hospital-name"
            type="text"
            required
            value={hospitalName}
            onChange={(e) => setHospitalName(e.target.value)}
            placeholder={lang === 'hi' ? 'उदा. सिटी मल्टी-स्पेशियलिटी हॉस्पिटल' : 'e.g. City Care Heart Institute'}
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] text-base md:text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors duration-150"
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="contact-city" className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
            {lang === 'hi' ? 'शहर / क्षेत्र' : 'City / Locality'}
          </label>
          <input
            id="contact-city"
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder={lang === 'hi' ? 'उदा. नई दिल्ली' : 'e.g. New Delhi'}
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] text-base md:text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors duration-150"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="min-w-0">
          <label htmlFor="contact-person-name" className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
            {lang === 'hi' ? 'संपर्क व्यक्ति का नाम *' : 'Contact Person *'}
          </label>
          <input
            id="contact-person-name"
            type="text"
            required
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder={lang === 'hi' ? 'डॉ. या एडमिन नाम' : 'Medical Director / Admin'}
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] text-base md:text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors duration-150"
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="contact-phone" className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
            {lang === 'hi' ? 'संपर्क मोबाइल नंबर' : 'Phone Number'}
          </label>
          <input
            id="contact-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98110 22334"
            className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] text-base md:text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors duration-150"
          />
        </div>
      </div>

      <div className="min-w-0">
        <label htmlFor="contact-email" className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
          {lang === 'hi' ? 'आधिकारिक ईमेल *' : 'Official Work Email *'}
        </label>
        <input
          id="contact-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@hospital.org"
          className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] text-base md:text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors duration-150"
        />
      </div>

      <div className="min-w-0">
        <label htmlFor="contact-message" className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5">
          {lang === 'hi' ? 'OPD और लैब का विवरण *' : 'OPD & Diagnostic Setup Details *'}
        </label>
        <textarea
          id="contact-message"
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            lang === 'hi'
              ? 'लैब कमरों की संख्या, OPD डॉक्टर और कतार आवश्यकता लिखें...'
              : 'Number of OPD chambers, diagnostic labs (ECG, Blood, X-Ray, USG), and preferred rollout timeline...'
          }
          className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] text-base md:text-sm text-[var(--text-primary)] outline-none resize-y focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors duration-150"
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <a
          href="mailto:onboarding@qcare.in?subject=QCare%20Hospital%20Onboarding"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1.5"
        >
          <Mail className="w-3.5 h-3.5" />
          <span>onboarding@qcare.in</span>
        </a>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2"
        >
          {submitting ? (
            <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span>{lang === 'hi' ? 'ऑनबोर्डिंग अनुरोध भेजें' : 'Send Onboarding Request'}</span>
        </button>
      </div>
    </form>
  );
};

interface ContactHospitalModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang?: 'en' | 'hi';
}

export const ContactHospitalModal: React.FC<ContactHospitalModalProps> = ({ isOpen, onClose, lang = 'en' }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-primary)] flex items-center justify-center shrink-0 mt-0.5">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="contact-modal-title" className="text-base font-bold text-[var(--text-primary)]">
                {lang === 'hi' ? 'नया अस्पताल जोड़ें (Contact Team)' : 'Hospital Onboarding Inquiry'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 max-w-prose">
                {lang === 'hi'
                  ? 'अस्पताल व स्टाफ पोर्टल हमारी टीम द्वारा वेरिफाई करके सेटअप किए जाते हैं।'
                  : 'New hospitals are provisioned by our onboarding team with custom OPD chambers, labs, and staff PINs.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close hospital contact dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-200/70 cursor-pointer transition-colors duration-150"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          <ContactHospitalForm lang={lang} />
        </div>
      </div>
    </div>
  );
};
