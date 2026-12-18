import React from 'react';
import { X, ShieldAlert, FileText } from 'lucide-react';

interface TermsModalProps {
  open: boolean;
  onClose: () => void;
  onAccept?: () => void;
  showAcceptButton?: boolean;
}

export const SEBI_DISCLAIMER_TEXT =
  'Disclaimer: FibTracer is NOT a SEBI-registered investment advisor, research analyst, or broker. All charts, technical indicators, Fibonacci retracements, Swing Pro V3 markers, and AI-generated outputs are strictly for educational and technical research purposes only and do not constitute financial, investment, or trading advice.';

export const TermsModal: React.FC<TermsModalProps> = ({
  open,
  onClose,
  onAccept,
  showAcceptButton = false,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#FBF8F3] border border-[#D6C7B2] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E2D7C5] bg-[#EFE6D8]/70 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileText className="w-4 h-4 text-amber-700" />
            <h3 className="text-base font-display font-bold text-stone-900">
              FibTracer Terms &amp; Conditions &amp; SEBI Disclaimer
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms and Conditions"
            className="p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-[#E2D7C5]/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-sm text-stone-700 leading-relaxed">
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed font-medium">{SEBI_DISCLAIMER_TEXT}</p>
          </div>

          <section className="space-y-1">
            <h4 className="font-semibold text-stone-900">1. Non-SEBI Registered Educational Platform</h4>
            <p className="text-xs text-stone-700">
              FibTracer is an independent technical analysis and educational software application. Neither FibTracer nor its creators are registered with the Securities and Exchange Board of India (SEBI) or any global financial regulatory authority as an Investment Adviser (IA), Research Analyst (RA), Portfolio Manager, or Broker.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-stone-900">2. No Financial or Trading Advice</h4>
            <p className="text-xs text-stone-700">
              Any BUY, STRONG BUY, SELL, WAIT, AVOID, Exact Buy/Sell levels, Stop Loss levels, Fibonacci retracements, or Profit Targets displayed by the platform or generated via AI are purely algorithmic and analytical outputs for study and hypothesis testing. They must not be treated as personalized investment advice or a solicitation to buy or sell securities.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-stone-900">3. Market Risk &amp; User Responsibility</h4>
            <p className="text-xs text-stone-700">
              Trading and investing in equities, indices, commodities, and cryptocurrencies carry substantial risk of financial loss. Past indicator performance or historical backtests do not guarantee future results. You are solely responsible for your own trading decisions and should consult a qualified, SEBI-registered financial advisor before committing capital.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-stone-900">4. Third-Party Data &amp; AI Output Limitations</h4>
            <p className="text-xs text-stone-700">
              Market quotes, OHLCV candles, and AI interpretations rely on third-party market feeds and generative AI models, which may occasionally experience latency, rate limits, or inaccuracies. FibTracer makes no warranties regarding completeness, timeliness, or uninterrupted availability.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-stone-900">5. Account &amp; Acceptable Use</h4>
            <p className="text-xs text-stone-700">
              By creating an account, you agree to provide accurate registration details, keep your password and security question confidential, and use FibTracer strictly for lawful personal research and educational purposes.
            </p>
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2D7C5] bg-[#EFE6D8]/50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#D6C7B2] bg-[#F5EFE6] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium cursor-pointer"
          >
            Close
          </button>
          {showAcceptButton && onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
            >
              I Agree &amp; Accept
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
