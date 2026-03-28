import { useState } from 'react';
import InputView from './components/InputView';
import ReviewView from './components/ReviewView';
import AnalysisView from './components/AnalysisView';
import { parseCaseStudy as aiParse } from './utils/aiParser';
import { parseCaseStudy as localParse } from './utils/parser';
import { DEFAULT_ASSUMPTIONS } from './data/assumptions';

const hasApiKey =
  import.meta.env.VITE_ANTHROPIC_API_KEY &&
  import.meta.env.VITE_ANTHROPIC_API_KEY !== 'your-api-key-here';

export default function App() {
  const [view, setView] = useState('input'); // 'input' | 'review' | 'analysis'
  const [rawText, setRawText] = useState('');
  const [parsedData, setParsedData] = useState(null);
  const [assumptions, setAssumptions] = useState(DEFAULT_ASSUMPTIONS);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [parseError, setParseError] = useState('');

  const handleSubmit = async (text, model) => {
    setIsLoading(true);
    setParseError('');
    setRawText(text);

    try {
      let parsed;
      if (hasApiKey) {
        setLoadingMsg(`Analyzing case study with Claude (${model === 'claude-sonnet-4-6' ? 'Sonnet — thorough' : 'Haiku — fast'})…`);
        parsed = await aiParse(text, model);
      } else {
        setLoadingMsg('Parsing with basic parser (no API key configured)…');
        parsed = localParse(text);
      }
      setParsedData(parsed);
      setView('review');
    } catch (err) {
      setParseError(err.message);
    } finally {
      setIsLoading(false);
      setLoadingMsg('');
    }
  };

  const handleConfirm = (confirmedData) => {
    setParsedData(confirmedData);
    setView('analysis');
  };

  const views = ['input', 'review', 'analysis'];

  return (
    <div className="min-h-screen bg-navy-dark">
      {/* Header */}
      <header className="bg-navy border-b border-navy-light px-6 py-3 flex items-center justify-between sticky top-0 z-40">
        <div>
          <h1 className="font-serif text-xl font-bold text-gold">NPFC Case Study Analyzer</h1>
          <p className="text-xs text-slate-400">National Personal Finance Challenge — Competition Prep Tool</p>
        </div>
        <div className="flex gap-2 items-center">
          {views.map((v, i) => (
            <button
              key={v}
              onClick={() => {
                if (isLoading) return;
                if (i === 0) setView(v);
                else if (parsedData) setView(v);
              }}
              className={`px-3 py-1 rounded text-sm font-semibold transition-colors ${
                view === v
                  ? 'bg-gold text-navy'
                  : 'text-slate-400 hover:text-white'
              } ${(i > 0 && !parsedData) || isLoading ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
              disabled={(i > 0 && !parsedData) || isLoading}
            >
              {i + 1}. {v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
          {/* AI indicator */}
          <div className={`ml-2 flex items-center gap-1.5 px-2 py-1 rounded text-xs font-semibold ${
            hasApiKey ? 'bg-green-900 text-green-300' : 'bg-yellow-900 text-yellow-300'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${hasApiKey ? 'bg-green-400' : 'bg-yellow-400'}`} />
            {hasApiKey ? 'AI Parser' : 'Basic Parser'}
          </div>
        </div>
      </header>

      {/* Loading overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/60 z-50 flex flex-col items-center justify-center gap-4">
          <div className="w-12 h-12 border-4 border-gold border-t-transparent rounded-full animate-spin" />
          <p className="text-white text-base font-semibold">{loadingMsg}</p>
          <p className="text-slate-400 text-sm">This usually takes 5–15 seconds</p>
        </div>
      )}

      {/* No-API-key warning banner */}
      {!hasApiKey && view === 'input' && (
        <div className="bg-yellow-900/50 border-b border-yellow-700 px-6 py-2 text-yellow-200 text-sm flex items-center gap-2">
          <span className="font-bold">⚠ Basic parser active.</span>
          Add <code className="bg-yellow-900 px-1 rounded">VITE_ANTHROPIC_API_KEY</code> to your <code className="bg-yellow-900 px-1 rounded">.env</code> file and restart for AI-powered parsing.
        </div>
      )}

      {/* Parse error banner */}
      {parseError && (
        <div className="bg-red-900/60 border-b border-red-700 px-6 py-2 text-red-200 text-sm flex items-center gap-2">
          <span className="font-bold">Parse error:</span> {parseError}
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 py-6">
        {view === 'input' && (
          <InputView onSubmit={handleSubmit} isLoading={isLoading} hasApiKey={hasApiKey} />
        )}
        {view === 'review' && parsedData && (
          <ReviewView
            data={parsedData}
            onConfirm={handleConfirm}
            onBack={() => setView('input')}
          />
        )}
        {view === 'analysis' && parsedData && (
          <AnalysisView
            data={parsedData}
            assumptions={assumptions}
            onAssumptionsChange={setAssumptions}
            onBack={() => setView('review')}
          />
        )}
      </main>
    </div>
  );
}
