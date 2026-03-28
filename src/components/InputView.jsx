import { useState, useRef } from 'react';
import { Upload, FileText, ChevronDown, AlertCircle, Zap, Brain } from 'lucide-react';
import { SAMPLE_CASES, SAMPLE_CASE_LIST } from '../data/sampleCases';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

const MODELS = [
  {
    id: 'claude-sonnet-4-6',
    label: 'Sonnet (Thorough)',
    description: 'Most accurate — recommended for competition prep',
    icon: Brain,
  },
  {
    id: 'claude-haiku-4-5-20251001',
    label: 'Haiku (Fast)',
    description: 'Faster & cheaper — good for quick testing',
    icon: Zap,
  },
];

export default function InputView({ onSubmit, isLoading, hasApiKey }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [fileLoading, setFileLoading] = useState(false);
  const [model, setModel] = useState('claude-sonnet-4-6');
  const fileRef = useRef();

  const handleSample = (key) => {
    if (key && SAMPLE_CASES[key]) {
      setText(SAMPLE_CASES[key].text);
      setError('');
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setFileLoading(true);
    setError('');

    try {
      const ext = file.name.split('.').pop().toLowerCase();
      const arrayBuffer = await file.arrayBuffer();

      if (ext === 'txt') {
        setText(new TextDecoder().decode(arrayBuffer));
      } else if (ext === 'pdf') {
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          fullText += content.items.map((item) => item.str).join(' ') + '\n';
        }
        if (!fullText.trim()) {
          setError('Could not extract text from this PDF. Please paste the case study text manually.');
          return;
        }
        setText(fullText);
      } else if (ext === 'docx') {
        const result = await mammoth.extractRawText({ arrayBuffer });
        setText(result.value);
      } else {
        setError('Unsupported file type. Please use .txt, .pdf, or .docx');
      }
    } catch (err) {
      setError(`File parsing error: ${err.message}`);
    } finally {
      setFileLoading(false);
      // Reset so same file can be re-uploaded
      e.target.value = '';
    }
  };

  const handleSubmit = () => {
    if (!text.trim()) {
      setError('Please paste a case study or upload a file.');
      return;
    }
    if (text.trim().length < 100) {
      setError('This text is too short to be a complete case study. Please provide the full text.');
      return;
    }
    setError('');
    onSubmit(text, model);
  };

  const busy = isLoading || fileLoading;
  const selectedModel = MODELS.find((m) => m.id === model);

  return (
    <div className="max-w-4xl mx-auto">
      {/* Page Header */}
      <div className="mb-6">
        <h2 className="font-serif text-2xl font-bold text-gold mb-1">Case Study Input</h2>
        <p className="text-slate-400 text-sm">
          Paste your NPFC case study text below, upload a file, or select one of the built-in sample cases.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        {/* Left panel: instructions + model picker */}
        <div className="lg:col-span-1 space-y-4">
          <div className="card">
            <div className="card-header">How It Works</div>
            <div className="space-y-3 text-sm text-slate-300">
              <div className="flex gap-2">
                <span className="text-gold font-bold flex-shrink-0">1.</span>
                <span>Paste your case study text or upload a .pdf / .docx / .txt file</span>
              </div>
              <div className="flex gap-2">
                <span className="text-gold font-bold flex-shrink-0">2.</span>
                <span>Claude reads the full narrative and extracts every financial detail</span>
              </div>
              <div className="flex gap-2">
                <span className="text-gold font-bold flex-shrink-0">3.</span>
                <span>Review and correct parsed values before analysis runs</span>
              </div>
              <div className="flex gap-2">
                <span className="text-gold font-bold flex-shrink-0">4.</span>
                <span>Get a full financial analysis, slide outline, and judge Q&A</span>
              </div>
              <div className="mt-3 p-2 bg-[#0f1724] rounded border border-[#2d4070] text-xs text-slate-400">
                <strong className="text-slate-300">Tags:</strong><br />
                <span className="tag-from-case mr-1">FROM CASE</span> = extracted from text<br />
                <span className="tag-assumed mr-1">ASSUMED</span> = standard default<br />
                <span className="tag-estimated mr-1">ESTIMATED</span> = calculated estimate
              </div>
            </div>
          </div>

          {/* Model Selector — only shown when API key is present */}
          {hasApiKey && (
            <div className="card">
              <div className="card-header">AI Model</div>
              <div className="space-y-2">
                {MODELS.map((m) => {
                  const Icon = m.icon;
                  const active = model === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setModel(m.id)}
                      className={`w-full text-left p-2.5 rounded border transition-colors ${
                        active
                          ? 'border-gold bg-gold/10 text-white'
                          : 'border-[#2d4070] hover:border-[#4060a0] text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-0.5">
                        <Icon size={13} className={active ? 'text-gold' : 'text-slate-400'} />
                        <span className="text-sm font-semibold">{m.label}</span>
                      </div>
                      <p className="text-xs text-slate-400 pl-5">{m.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="card lg:col-span-2">
          <div className="card-header">Case Study Text</div>

          {/* Toolbar */}
          <div className="flex flex-wrap gap-2 mb-3">
            {/* Sample Dropdown */}
            <div className="relative">
              <select
                onChange={(e) => handleSample(e.target.value)}
                className="pr-8 appearance-none cursor-pointer"
                defaultValue=""
                disabled={busy}
              >
                <option value="">Load Sample Case...</option>
                {SAMPLE_CASE_LIST.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2 top-2 pointer-events-none text-slate-400" />
            </div>

            {/* File Upload */}
            <button
              onClick={() => fileRef.current.click()}
              className="btn-secondary flex items-center gap-2 text-sm py-1.5"
              disabled={busy}
            >
              <Upload size={14} />
              {fileLoading ? 'Reading file…' : 'Upload File'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleFile}
              className="hidden"
            />

            {text && (
              <button
                onClick={() => { setText(''); setError(''); }}
                className="btn-danger text-sm py-1.5"
                disabled={busy}
              >
                Clear
              </button>
            )}
          </div>

          {/* Text Area */}
          <textarea
            value={text}
            onChange={(e) => { setText(e.target.value); setError(''); }}
            placeholder={`Paste your case study text here...\n\nExample:\nThe Smith Family Case Study\nJohn Smith (42) and Mary Smith (39) are married and live in...\nJohn works as an engineer earning $95,000/year...\nMary is a nurse earning $75,000/year...`}
            className="w-full h-72 font-mono text-xs resize-y leading-relaxed"
            spellCheck={false}
            disabled={busy}
          />

          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              {text.length > 0 && `${text.length.toLocaleString()} characters`}
            </span>
            {error && (
              <div className="flex items-center gap-1 text-red-400 text-sm">
                <AlertCircle size={14} />
                {error}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Submit */}
      <div className="flex items-center justify-end gap-3">
        {hasApiKey && (
          <span className="text-xs text-slate-500">
            Using <span className="text-slate-300">{selectedModel?.label}</span>
          </span>
        )}
        <button
          onClick={handleSubmit}
          className="btn-primary flex items-center gap-2 text-base px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={busy}
        >
          <FileText size={16} />
          {isLoading ? 'Analyzing…' : 'Analyze Case Study'}
        </button>
      </div>
    </div>
  );
}
