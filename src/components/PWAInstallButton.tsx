import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../pwa/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        data-testid="pwa-install-btn"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--acc)] px-3.5 py-2 text-xs font-bold text-[var(--on)] transition-opacity hover:opacity-95 focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 whitespace-nowrap shrink-0 sm:text-sm"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-ios-install-btn"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--pan)] px-3 py-2 text-xs font-bold text-[var(--ink)] transition-colors hover:bg-[var(--pan2)] focus-visible:outline-3 focus-visible:outline-[var(--acc2)] focus-visible:outline-offset-2 whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5 text-[var(--acc)]" aria-hidden="true" />
          <span>تثبيت على iOS</span>
        </button>

        {showIOSGuide ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-[20px] border border-[var(--line)] bg-[var(--pan)] p-5 text-start">
              <div className="flex items-center justify-between gap-2">
                <h3 id="ios-install-title" className="text-base font-extrabold text-[var(--ink)]">
                  تثبيت ستوديو صدى على iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--pan2)] text-[var(--ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 list-decimal space-y-2 ps-5 text-sm text-[var(--mut)]">
                <li>
                  اضغط على زر <strong className="text-[var(--ink)]">المشاركة (Share)</strong> في شريط متصفح Safari.
                </li>
                <li>
                  مرّر للأسفل واختر <strong className="text-[var(--ink)]">إضافة إلى الشاشة الرئيسية</strong>.
                </li>
                <li>
                  اضغط <strong className="text-[var(--ink)]">إضافة</strong> لتشغيل التطبيق بدون إنترنت وبوضع ملء الشاشة.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[44px] w-full rounded-xl bg-[var(--acc)] py-2.5 text-sm font-bold text-[var(--on)]"
              >
                فهمت
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
};
