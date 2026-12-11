import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { canInstall, isIOS, hasNativePrompt, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install for full-screen landscape play"
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] text-[#1e293b] border-[2.5px] border-[#1e293b] shadow-[0_3px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0 text-[#16a34a]" />
        Full-Screen App
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] p-5 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Play Full-Screen on iPhone
              </h2>
              <button
                type="button"
                aria-label="Close instructions"
                onClick={() => setShowIOSGuide(false)}
                className="w-8 h-8 rounded-lg bg-[#f6e7cb] hover:bg-[#ebd4ac] border-2 border-[#1e293b] flex items-center justify-center text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2 text-sm font-medium text-slate-700">
              <li className="flex items-start gap-2">
                <span className="font-display font-extrabold text-[#2563eb]">1.</span>
                <span>
                  Tap the Safari <Share className="inline w-4 h-4 -mt-0.5 text-[#2563eb]" />{' '}
                  <strong>Share</strong> button.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-display font-extrabold text-[#2563eb]">2.</span>
                <span>
                  Choose <strong>Add to Home Screen</strong>, then launch from your Home Screen in landscape for edge-to-edge full screen.
                </span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
