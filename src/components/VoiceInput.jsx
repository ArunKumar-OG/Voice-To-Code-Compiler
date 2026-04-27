import { useState, useCallback } from 'react';
import { FiMic, FiMicOff, FiZap, FiAlertCircle, FiCheckCircle, FiArrowDownCircle } from 'react-icons/fi';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { convertVoiceToCode } from '../services/VoiceParser';

// ─── Status badge helper ──────────────────────────────────────────────────────
const STATUS = {
  IDLE: 'idle',
  LISTENING: 'listening',
  PROCESSING: 'processing',
  DONE: 'done',
  ERROR: 'error',
};

// ─── Pulse Ring Animation (CSS-in-JS via inline style) ──────────────────────
const pulseStyle = `
  @keyframes voicePulse {
    0%   { transform: scale(1);   opacity: 0.7; }
    70%  { transform: scale(1.55); opacity: 0;  }
    100% { transform: scale(1.55); opacity: 0;  }
  }
  @keyframes voicePulse2 {
    0%   { transform: scale(1);   opacity: 0.5; }
    70%  { transform: scale(1.8); opacity: 0;  }
    100% { transform: scale(1.8); opacity: 0;  }
  }
  .voice-pulse::before {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 50%;
    background: rgba(139, 92, 246, 0.55);
    animation: voicePulse 1.4s ease-out infinite;
  }
  .voice-pulse::after {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
    background: rgba(139, 92, 246, 0.25);
    animation: voicePulse2 1.4s ease-out infinite 0.35s;
  }
  @keyframes typingDots {
    0%, 80%, 100% { opacity: 0.2; transform: translateY(0); }
    40%            { opacity: 1;   transform: translateY(-4px); }
  }
  .typing-dot { animation: typingDots 1.2s infinite; }
  .typing-dot:nth-child(2) { animation-delay: 0.2s; }
  .typing-dot:nth-child(3) { animation-delay: 0.4s; }
`;

function injectStyles() {
  if (document.getElementById('voice-input-styles')) return;
  const style = document.createElement('style');
  style.id = 'voice-input-styles';
  style.textContent = pulseStyle;
  document.head.appendChild(style);
}

// ─── Main Component ───────────────────────────────────────────────────────────
const VoiceInput = ({ onCodeGenerated }) => {
  const [status, setStatus] = useState(STATUS.IDLE);
  const [liveText, setLiveText] = useState('');   // interim speech text
  const [lastTranscript, setLastTranscript] = useState(''); // final speech
  const [generatedCode, setGeneratedCode] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);

  injectStyles();

  const handleTranscript = useCallback(async (finalText) => {
    setLastTranscript(finalText);
    setLiveText('');
    setStatus(STATUS.PROCESSING);
    setGeneratedCode('');
    setVoiceError('');

    try {
      const code = await convertVoiceToCode(finalText);
      if (code && code.trim()) {
        setGeneratedCode(code.trim());
        setStatus(STATUS.DONE);
      } else {
        setVoiceError('Could not generate code from that speech. Please try again.');
        setStatus(STATUS.ERROR);
      }
    } catch (err) {
      setVoiceError('Failed to convert speech to code. Please try again.');
      setStatus(STATUS.ERROR);
    }
  }, []);

  const handleInterim = useCallback((text) => {
    setLiveText(text);
  }, []);

  const { isListening, error: speechError, isSupported, startListening, stopListening } = useVoiceInput({
    onTranscript: handleTranscript,
    onInterim: handleInterim,
  });

  const handleMicClick = () => {
    if (isListening) {
      stopListening();
      setStatus(STATUS.IDLE);
      setLiveText('');
    } else {
      setStatus(STATUS.LISTENING);
      setLiveText('');
      setGeneratedCode('');
      setVoiceError('');
      setLastTranscript('');
      startListening();
    }
  };

  const handleInsert = () => {
    if (generatedCode) {
      onCodeGenerated(generatedCode);
      setStatus(STATUS.IDLE);
      setGeneratedCode('');
      setLastTranscript('');
      setLiveText('');
    }
  };

  const handleReset = () => {
    stopListening();
    setStatus(STATUS.IDLE);
    setLiveText('');
    setLastTranscript('');
    setGeneratedCode('');
    setVoiceError('');
  };

  // Unsupported browser banner
  if (!isSupported) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-3 mb-4">
        <FiAlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-semibold text-amber-800 text-sm">Voice input not supported</p>
          <p className="text-amber-700 text-xs mt-0.5">
            Please use <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong> to use Voice-to-Code.
          </p>
        </div>
      </div>
    );
  }

  const micBtnColor = isListening
    ? 'bg-gradient-to-br from-violet-500 to-purple-600 shadow-purple-300/60 shadow-lg'
    : status === STATUS.DONE
    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-300/50 shadow-md'
    : status === STATUS.ERROR
    ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-300/50 shadow-md'
    : 'bg-gradient-to-br from-violet-500 to-purple-600 shadow-purple-200/60 shadow-md hover:shadow-purple-300/70 hover:shadow-lg';

  return (
    <div className="mb-4">
      {/* ── Header toggle ── */}
      <button
        onClick={() => setIsExpanded(v => !v)}
        className="flex items-center w-full gap-2 text-left mb-2 group"
        id="voice-panel-toggle"
      >
        <div className="bg-gradient-to-r from-violet-500 to-purple-600 p-2 rounded-xl">
          <FiMic className="w-4 h-4 text-white" />
        </div>
        <div className="flex-1">
          <span className="text-sm font-semibold text-slate-800 group-hover:text-purple-700 transition-colors">
            Voice to Code
          </span>
          <span className="ml-2 text-xs text-slate-500">
            {isExpanded ? 'Click to collapse' : 'Click to speak your code'}
          </span>
        </div>

      </button>

      {/* ── Collapsed state ── */}
      {!isExpanded && (
        <div className="h-0.5 bg-gradient-to-r from-violet-200 via-purple-100 to-transparent rounded-full mb-1" />
      )}

      {/* ── Expanded panel ── */}
      {isExpanded && (
        <div className="rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50 to-violet-50 p-4 mb-4">

          {/* Mic button + status row */}
          <div className="flex items-center gap-4 mb-4">
            {/* Mic Button */}
            <div className="relative flex items-center justify-center">
              {isListening && (
                <>
                  <div className="voice-pulse" style={{ position: 'absolute', width: 52, height: 52, borderRadius: '50%' }} />
                </>
              )}
              <button
                onClick={handleMicClick}
                disabled={status === STATUS.PROCESSING}
                id="voice-mic-btn"
                className={`relative z-10 w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer ${micBtnColor} ${status === STATUS.PROCESSING ? 'opacity-60 cursor-not-allowed' : 'hover:scale-105 active:scale-95'}`}
                title={isListening ? 'Stop recording' : 'Start recording'}
              >
                {isListening
                  ? <FiMicOff className="w-6 h-6 text-white" />
                  : status === STATUS.DONE
                  ? <FiCheckCircle className="w-6 h-6 text-white" />
                  : <FiMic className="w-6 h-6 text-white" />
                }
              </button>
            </div>

            {/* Status text */}
            <div className="flex-1 min-w-0">
              {status === STATUS.IDLE && !voiceError && (
                <div>
                  <p className="text-sm font-semibold text-slate-700">Ready to listen</p>
                  <p className="text-xs text-slate-500 mt-0.5">Click the mic and speak naturally</p>
                  <p className="text-xs text-purple-600 mt-1 italic">
                    e.g. "write binary search" or "loop from 1 to n and print i"
                  </p>
                </div>
              )}
              {status === STATUS.LISTENING && (
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="inline-block w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    <p className="text-sm font-semibold text-red-600">Recording…</p>
                  </div>
                  <p className="text-xs text-slate-600">Speak your instruction. Recording stops automatically on silence.</p>
                </div>
              )}
              {status === STATUS.PROCESSING && (
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <FiZap className="w-4 h-4 text-purple-600" />
                    <p className="text-sm font-semibold text-purple-700">Converting to code…</p>
                    <span className="flex gap-1 ml-1">
                      <span className="typing-dot w-1.5 h-1.5 bg-purple-400 rounded-full inline-block" />
                      <span className="typing-dot w-1.5 h-1.5 bg-purple-400 rounded-full inline-block" />
                      <span className="typing-dot w-1.5 h-1.5 bg-purple-400 rounded-full inline-block" />
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">"{lastTranscript}"</p>
                </div>
              )}
              {status === STATUS.DONE && (
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <FiCheckCircle className="w-4 h-4 text-emerald-600" />
                    <p className="text-sm font-semibold text-emerald-700">Code generated!</p>
                  </div>
                  <p className="text-xs text-slate-500 truncate">"{lastTranscript}"</p>
                </div>
              )}
              {(status === STATUS.ERROR || (speechError && !isListening)) && (
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <FiAlertCircle className="w-4 h-4 text-rose-600" />
                    <p className="text-sm font-semibold text-rose-700">Error</p>
                  </div>
                  <p className="text-xs text-rose-600">{voiceError || speechError}</p>
                </div>
              )}
            </div>

            {/* Reset button when not idle/listening */}
            {(status === STATUS.DONE || status === STATUS.ERROR || status === STATUS.PROCESSING) && (
              <button
                onClick={handleReset}
                className="text-xs text-slate-500 hover:text-slate-700 underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Live Transcript Bubble */}
          {(liveText || (isListening && !liveText)) && (
            <div className="rounded-xl bg-white border border-purple-200 px-4 py-3 mb-3 shadow-sm">
              <p className="text-xs text-purple-600 font-medium mb-1 uppercase tracking-wide">Hearing…</p>
              <p className="text-sm text-slate-700 italic min-h-[1.25rem]">
                {liveText || <span className="text-slate-400">Listening for speech…</span>}
              </p>
            </div>
          )}

          {/* Generated Code Preview */}
          {status === STATUS.DONE && generatedCode && (
            <div className="rounded-xl bg-slate-900 border border-slate-700 overflow-hidden shadow-lg">
              <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700">
                <div className="flex items-center gap-2">
                  <FiZap className="w-3.5 h-3.5 text-purple-400" />
                  <span className="text-xs font-semibold text-purple-300 uppercase tracking-wider">Generated Code</span>
                </div>
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-500/70" />
                  <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
                  <div className="w-3 h-3 rounded-full bg-green-500/70" />
                </div>
              </div>
              <pre
                id="voice-generated-code"
                className="px-4 py-3 text-sm font-mono text-emerald-300 whitespace-pre-wrap overflow-x-auto"
              >
                {generatedCode}
              </pre>
              <div className="px-4 py-3 bg-slate-800/50 border-t border-slate-700 flex justify-end">
                <button
                  onClick={handleInsert}
                  id="voice-insert-btn"
                  className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95"
                >
                  <FiArrowDownCircle className="w-4 h-4" />
                  Insert into Editor
                </button>
              </div>
            </div>
          )}

          {/* Usage tips at idle */}
          {status === STATUS.IDLE && !voiceError && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
              {[
                { speech: '"write binary search"', code: '→ full algorithm (instant)' },
                { speech: '"write bubble sort"', code: '→ full sort function' },
                { speech: '"loop from 1 to n and print i"', code: 'while i <= n: print(i)' },
                { speech: '"if x greater than 0 then print x"', code: 'if x > 0: print(x)' },
                { speech: '"take input x then take input y"', code: 'x = input() / y = input()' },
                { speech: '"total equals price plus rate times 60"', code: 't1=rate*60 / total=price+t1' },
              ].map((tip, i) => (
                <div key={i} className="bg-white/70 rounded-lg px-3 py-2 border border-purple-100">
                  <p className="text-xs text-purple-700 font-medium">{tip.speech}</p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">→ {tip.code}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VoiceInput;
