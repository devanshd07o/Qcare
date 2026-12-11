import React, { useState } from 'react';
import { ArrowLeft, Mail, Phone, Clock, ShieldCheck, FileText, CheckCircle2, Send, Building2 } from 'lucide-react';
import { contactApi } from '../../api/client';
import { QCareCapsuleSlideButton, QCareDotPattern, QCareMagicCard } from './AnimatedControls';

export type PublicInfoRoute = 'contact' | 'privacy' | 'terms';

interface PublicInfoPageProps {
  page: PublicInfoRoute;
  lang: 'en' | 'hi';
  onToggleLanguage: () => void;
  onBackHome: () => void;
  onNavigatePage: (page: PublicInfoRoute) => void;
  onOpenLogin: () => void;
}

export const PublicInfoPages: React.FC<PublicInfoPageProps> = ({
  page,
  lang,
  onToggleLanguage,
  onBackHome,
  onNavigatePage,
  onOpenLogin,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas-tinted)] text-[var(--text-primary)] font-sans selection:bg-[var(--accent-primary)] selection:text-white">
      {/* Shared Lightweight Blur Header */}
      <header className="qc-sticky-header sticky top-0 z-[70]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[74px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={onBackHome}
              className="qc-header-pill !px-3 !min-h-[40px] text-xs inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'होम' : 'Home'}</span>
            </button>
            <img src="/logo-glossy.png" alt="QCare" className="h-9 sm:h-11 w-auto object-contain select-none" />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="qc-header-pill !min-h-[40px] !bg-[var(--bg-page)] !border-[var(--border-subtle)] !px-3.5 text-xs font-semibold text-[var(--text-primary)]"
            >
              {lang === 'hi' ? 'English' : 'हिंदी'}
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="qc-header-pill-primary !min-h-[40px] !px-4 text-xs sm:text-sm"
            >
              {lang === 'hi' ? 'पोर्टल लॉगिन' : 'Portal Login'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {page === 'contact' && <ContactPageContent lang={lang} />}
        {page === 'privacy' && <PrivacyPageContent lang={lang} />}
        {page === 'terms' && <TermsPageContent lang={lang} />}
      </main>

      <footer className="bg-[var(--footer-bg)] text-[var(--footer-text)] border-t border-[var(--footer-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[var(--footer-muted)]">
          <span>© 2026 QCare Clinical Systems</span>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={onBackHome} className="hover:text-white cursor-pointer transition-colors">
              {lang === 'hi' ? 'होम' : 'Home'}
            </button>
            <button type="button" onClick={() => onNavigatePage('contact')} className="hover:text-white cursor-pointer transition-colors">
              {lang === 'hi' ? 'संपर्क करें' : 'Contact Us'}
            </button>
            <button type="button" onClick={() => onNavigatePage('privacy')} className="hover:text-white cursor-pointer transition-colors">
              {lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
            </button>
            <button type="button" onClick={() => onNavigatePage('terms')} className="hover:text-white cursor-pointer transition-colors">
              {lang === 'hi' ? 'नियम व शर्तें' : 'Terms of Service'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

const ContactPageContent: React.FC<{ lang: 'en' | 'hi' }> = ({ lang }) => {
  const [topic, setTopic] = useState<'patient' | 'hospital' | 'technical'>('patient');
  const [name, setName] = useState('');
  const [orgOrHospital, setOrgOrHospital] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{ id: string; mailto?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError(lang === 'hi' ? 'कृपया अपना नाम लिखें।' : 'Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(lang === 'hi' ? 'कृपया मान्य ईमेल पता दर्ज करें।' : 'Please enter a valid email address.');
      return;
    }
    if (message.trim().length < 5) {
      setError(lang === 'hi' ? 'कृपया अपनी समस्या या संदेश लिखें।' : 'Please briefly describe how we can help.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await contactApi.submitInquiry({
        hospitalName: orgOrHospital.trim() || `Support (${topic})`,
        city: topic,
        contactName: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        message: message.trim(),
      });
      setReceipt({ id: res.id });
    } catch {
      const subject = encodeURIComponent(`QCare Support (${topic}): ${name.trim()}`);
      const body = encodeURIComponent(
        `Topic: ${topic}\nName: ${name.trim()}\nHospital / Pass ID: ${orgOrHospital.trim() || '-'}\nPhone: ${phone.trim() || '-'}\nEmail: ${email.trim()}\n\nMessage:\n${message.trim()}`
      );
      setReceipt({
        id: 'DIRECT-EMAIL',
        mailto: `mailto:support@qcare.in?subject=${subject}&body=${body}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className="relative overflow-hidden bg-[var(--bg-surface)] rounded-b-[2rem] sm:rounded-b-[2.5rem] border-b border-[var(--border-tint)] py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
        <QCareDotPattern width={22} height={22} cr={1.05} className="opacity-55 [mask-image:radial-gradient(ellipse_at_70%_35%,white_15%,transparent_76%)]" />
        <div className="relative z-10 max-w-6xl mx-auto">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
            {lang === 'hi' ? 'सहायता एवं संपर्क' : 'Contact & Support'}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--sidebar-bg)] tracking-tight mt-2 text-balance">
            {lang === 'hi' ? 'QCare टीम से संपर्क करें' : 'How can we help you today?'}
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-prose mt-2 leading-relaxed">
            {lang === 'hi'
              ? 'चाहे आप अस्पताल विज़िट पास के बारे में पूछना चाहें, स्टाफ खाता जुड़वाना चाहें या कोई तकनीकी समस्या बतानी हो—सीधे संदेश भेजें।'
              : 'Reach out regarding an active patient visit pass, onboarding a hospital campus, or reporting a technical issue.'}
          </p>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-5 space-y-4">
          <QCareMagicCard className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--sidebar-bg)]">
              {lang === 'hi' ? 'सीधा संपर्क विवरण' : 'Direct Support Channels'}
            </h2>
            <div className="space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[var(--accent-primary)] mt-1 shrink-0" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {lang === 'hi' ? 'सामान्य सहायता और मरीज़' : 'Patient & General Help'}
                  </div>
                  <a href="mailto:support@qcare.in" className="font-semibold text-[var(--sidebar-bg)] hover:text-[var(--accent-primary)]">
                    support@qcare.in
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Building2 className="w-4 h-4 text-[var(--accent-primary)] mt-1 shrink-0" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {lang === 'hi' ? 'अस्पताल पंजीकरण' : 'Hospital Onboarding'}
                  </div>
                  <a href="mailto:onboarding@qcare.in" className="font-semibold text-[var(--sidebar-bg)] hover:text-[var(--accent-primary)]">
                    onboarding@qcare.in
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[var(--accent-primary)] mt-1 shrink-0" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {lang === 'hi' ? 'हेल्पडेस्क फोन' : 'Central Helpdesk'}
                  </div>
                  <span className="font-semibold text-[var(--sidebar-bg)] tabular-nums">+91 11 4100 2200</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[var(--accent-primary)] mt-1 shrink-0" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {lang === 'hi' ? 'कार्य समय' : 'Support Hours'}
                  </div>
                  <span className="text-[var(--text-secondary)] tabular-nums">Mon – Sat · 08:00 AM – 06:00 PM IST</span>
                </div>
              </div>
            </div>
          </QCareMagicCard>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7 shadow-[0_14px_34px_-22px_rgba(16,42,67,0.16)]">
            {receipt ? (
              <div className="py-6 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-lg font-bold text-[var(--sidebar-bg)]">
                      {lang === 'hi' ? 'संदेश तैयार / दर्ज हो गया है' : 'Inquiry Received'}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] mt-1">
                      {lang === 'hi'
                        ? 'हमारी टीम आपके दिए गए ईमेल पर कार्य समय के भीतर उत्तर देगी।'
                        : 'Our clinical operations team will respond to your email during support hours.'}
                    </p>
                  </div>
                </div>
                {receipt.mailto && (
                  <a
                    href={receipt.mailto}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-semibold"
                  >
                    <Mail className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'ईमेल ऐप में भेजें' : 'Open in Email App'}</span>
                  </a>
                )}
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setReceipt(null);
                      setMessage('');
                    }}
                    className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    {lang === 'hi' ? 'एक और संदेश भेजें' : 'Send another message'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-[var(--sidebar-bg)] uppercase tracking-wider block mb-2">
                    {lang === 'hi' ? 'विषय चुनें' : 'How can we assist?'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'patient' as const, en: 'Patient Pass', hi: 'मरीज़ सहायता' },
                      { id: 'hospital' as const, en: 'Hospital Setup', hi: 'नया अस्पताल' },
                      { id: 'technical' as const, en: 'Bug / Help', hi: 'तकनीकी समस्या' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTopic(opt.id)}
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                          topic === opt.id
                            ? 'bg-[var(--sidebar-bg)] text-white border-[var(--sidebar-bg)]'
                            : 'bg-[var(--bg-page)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--sidebar-bg)]'
                        }`}
                      >
                        {lang === 'hi' ? opt.hi : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                      {lang === 'hi' ? 'आपका नाम *' : 'Your Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={lang === 'hi' ? 'उदा. रोहित शर्मा' : 'Full name'}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base md:text-sm outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                      {lang === 'hi' ? 'अस्पताल नाम या पास ID' : 'Hospital / Pass ID (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={orgOrHospital}
                      onChange={(e) => setOrgOrHospital(e.target.value)}
                      placeholder="MAX-01 or QC-9411"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base md:text-sm outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                      {lang === 'hi' ? 'ईमेल *' : 'Email Address *'}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base md:text-sm outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                      {lang === 'hi' ? 'मोबाइल नंबर' : 'Phone (Optional)'}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98214 73620"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base md:text-sm tabular-nums outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                    {lang === 'hi' ? 'विवरण *' : 'Message *'}
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={lang === 'hi' ? 'अपनी बात स्पष्ट लिखें...' : 'Tell us what happened or what your hospital team needs...'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base md:text-sm outline-none focus:border-[var(--accent-primary)] resize-y"
                  />
                </div>

                <QCareCapsuleSlideButton type="submit" disabled={submitting} icon={<Send className="w-4 h-4" />}>
                  {submitting ? (lang === 'hi' ? 'भेज रहे हैं...' : 'Sending...') : (lang === 'hi' ? 'संदेश भेजें' : 'Send Message')}
                </QCareCapsuleSlideButton>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
};

const PrivacyPageContent: React.FC<{ lang: 'en' | 'hi' }> = ({ lang }) => (
  <>
    <section className="relative overflow-hidden bg-[var(--bg-surface)] rounded-b-[2rem] border-b border-[var(--border-tint)] py-10 px-4 sm:px-6 lg:px-8">
      <QCareDotPattern width={22} height={22} cr={1.05} className="opacity-50" />
      <div className="relative z-10 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent-primary)]">
          <ShieldCheck className="w-4 h-4" />
          <span>{lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}</span>
        </div>
        <h1 className="text-3xl font-extrabold text-[var(--sidebar-bg)] mt-2">
          {lang === 'hi' ? 'मरीज़ और अस्पताल डेटा की सुरक्षा' : 'How QCare handles visit & health information'}
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-1.5 tabular-nums">Effective Date: December 2026</p>
      </div>
    </section>

    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6 text-sm text-[var(--text-secondary)] leading-[1.7] max-w-none">
        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '1. कौन सी जानकारी ली जाती है' : '1. Information We Collect'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'OPD पंजीकरण और कतार पास बनाने के लिए आपका नाम, मोबाइल नंबर, उम्र, लिंग, और मुख्य लक्षण या विज़िट कारण लिया जाता है। लैब जाँच परिणाम व पर्ची केवल संबंधित अस्पताल के अधिकृत डॉक्टर, लैब और फार्मेसी डेस्क द्वारा दर्ज किए जाते हैं।'
              : 'When registering for an outpatient visit, QCare collects your name, contact number, email address, age, gender, and optional visit complaint so your selected hospital can issue an OPD token, track test queues, and display completed lab reports.'}
          </p>
        </div>

        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '2. डेटा अलगाव और उपयोग' : '2. Multi-Hospital Isolation & Zero Ad Selling'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'प्रत्येक अस्पताल का डेटा उसके अलग अस्पताल कोड (जैसे MAX-01) तक सीमित रहता है। QCare मरीज़ों का डेटा किसी तीसरे पक्ष को विज्ञापन या मार्केटिंग के लिए नहीं बेचता है।'
              : 'Every hospital tenant operates on isolated hospital records linked to its designated hospital code. Patient health details and diagnostic reports are never sold, rented, or shared with third-party advertisers.'}
          </p>
        </div>

        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '3. स्थानीय सत्र एवं याद रखने के विकल्प' : '3. Browser Storage & Local Preferences'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'तेज़ पहुँच के लिए आपका हाल ही में चुना गया अस्पताल और यदि आप "Remember me" चुनते हैं तो गैर-संवेदनशील डेस्क विवरण ब्राउज़र में सुरक्षित सहेजा जाता है। पिन (PIN) कभी असुरक्षित टेक्स्ट के रूप में सेव नहीं होता।'
              : 'To prevent repetitive data entry, QCare stores non-sensitive UI preferences such as display language and recent hospital selection locally in your browser. Staff authentication PINs are never saved in browser local storage.'}
          </p>
        </div>

        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '4. संपर्क एवं डेटा सुधार' : '4. Record Corrections & Support'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'किसी भी त्रुटि को ठीक कराने या डेटा संबंधी प्रश्न के लिए support@qcare.in पर संपर्क करें।'
              : 'Patients may request correction or removal of outpatient intake records by contacting their hospital reception desk or emailing support@qcare.in.'}
          </p>
        </div>
      </div>
    </section>
  </>
);

const TermsPageContent: React.FC<{ lang: 'en' | 'hi' }> = ({ lang }) => (
  <>
    <section className="relative overflow-hidden bg-[var(--bg-surface)] rounded-b-[2rem] border-b border-[var(--border-tint)] py-10 px-4 sm:px-6 lg:px-8">
      <QCareDotPattern width={22} height={22} cr={1.05} className="opacity-50" />
      <div className="relative z-10 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent-primary)]">
          <FileText className="w-4 h-4" />
          <span>{lang === 'hi' ? 'नियम व शर्तें' : 'Terms of Service'}</span>
        </div>
        <h1 className="text-3xl font-extrabold text-[var(--sidebar-bg)] mt-2">
          {lang === 'hi' ? 'QCare सेवा उपयोग की शर्तें' : 'Platform Terms of Use & Clinical Boundaries'}
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-1.5 tabular-nums">Effective Date: December 2026</p>
      </div>
    </section>

    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6 text-sm text-[var(--text-secondary)] leading-[1.7] max-w-none">
        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '1. कतार प्रबंधन की भूमिका' : '1. Queue Workflow vs Medical Advice'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'QCare केवल अस्पताल की OPD कतार, जाँच कक्ष मार्गदर्शन, लैब रिपोर्ट प्रदर्शन और फार्मेसी समन्वय का डिजिटल माध्यम है। सभी चिकित्सकीय निर्णय, जाँच और दवाइयाँ पंजीकृत डॉक्टर व अस्पताल द्वारा ही तय की जाती हैं।'
              : 'QCare coordinates outpatient queues, room directions, diagnostic report delivery, and pharmacy dispensing records for participating clinics and hospitals. QCare is not a medical provider; all clinical diagnoses and prescriptions remain solely under the treating doctor and hospital.'}
          </p>
        </div>

        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '2. आपातकालीन स्थिति' : '2. Medical Emergencies'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'किसी भी गंभीर या आपातकालीन चिकित्सा स्थिति में ऑनलाइन प्रतीक्षा समय पर निर्भर न रहें—तुरंत नजदीकी अस्पताल के आपातकालीन (Emergency/Casualty) वार्ड में जाएं।'
              : 'Estimated wait indicators and recommended test-room sequences reflect active routine queues. In any urgent or life-threatening situation, proceed immediately to hospital emergency care rather than waiting for online tokens.'}
          </p>
        </div>

        <div className="space-y-2 max-w-prose">
          <h2 className="text-lg font-bold text-[var(--sidebar-bg)]">
            {lang === 'hi' ? '3. स्टाफ खाता जिम्मेदारी' : '3. Staff Access & Conduct'}
          </h2>
          <p>
            {lang === 'hi'
              ? 'डॉक्टर, लैब व फार्मेसी पोर्टल केवल अधिकृत अस्पताल कर्मचारियों के लिए हैं। अपने अस्पताल पिन और स्टाफ आईडी की गोपनीयता बनाए रखना संबंधित उपयोगकर्ता की जिम्मेदारी है।'
              : 'Clinical staff accounts (Doctor OPD, Lab Counter, Pharmacy) are restricted to authorized personnel provisioned by an onboarded hospital. Staff members must safeguard workstation PINs and enter accurate patient observations.'}
          </p>
        </div>
      </div>
    </section>
  </>
);
