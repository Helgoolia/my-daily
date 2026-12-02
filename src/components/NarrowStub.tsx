import { useState } from 'react';
import { LogoMark } from './Logo';
import { t, type Lang } from '../lib/i18n';
import { savedTesterTag } from '../lib/clarity';

/**
 * < 768 px. A phone can't be made wider, so it gets its own message and a way to pass the link to a computer
 * (the tester tag goes along, so the laptop session is tagged too). A narrow desktop window just asks to widen it.
 */
export function NarrowStub({ lang }: { lang: Lang }) {
  // Touch screen (phone or a small tablet) or a really small screen: widening the window isn't an option
  const phone = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || screen.width < 600);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const tag = savedTesterTag();
    const url = location.origin + '/' + (tag ? `?t=${encodeURIComponent(tag)}` : '');
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      prompt(t(lang, 'copyLink'), url);
    }
  };

  return (
    <main className="too-narrow">
      <LogoMark />
      {/* Figma: 5 · Narrow windows → Phone · 390 / Too narrow · 600 — title one line, then reason + what to do (secondary, 8 px further down) */}
      <h1 className="t-heading-m">{t(lang, phone ? 'phoneTitle' : 'tooNarrowTitle')}</h1>
      {phone ? (
        <div className="too-narrow-subtitle">
          <p className="t-body-m">{t(lang, 'phoneReason')}</p>
          <p className="t-body-m">{t(lang, 'phoneAction')}</p>
        </div>
      ) : (
        <p className="t-body-m">{t(lang, 'tooNarrowBody')}</p>
      )}
      {phone && (
        <button type="button" className="button button-secondary too-narrow-copy" onClick={copy} aria-live="polite">
          {t(lang, copied ? 'linkCopied' : 'copyLink')}
        </button>
      )}
    </main>
  );
}
