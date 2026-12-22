import React, { useState } from 'react';
import { Pill, Upload, Search, ShieldAlert, CheckCircle2, HelpCircle, ExternalLink, Loader2 } from 'lucide-react';
import { api, getApiError } from '../api/client';

const SAMPLE_MEDS = ['Paracetamol', 'Cetirizine', 'ORS', 'Amoxicillin', 'Omeprazole'];

export function MedicineAiPage() {
  const [query, setQuery] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleFileChange = (e) => {
    const picked = e.target.files?.[0] || null;
    if (!picked) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(picked.type)) {
      setError('Please upload a JPEG, PNG, or WEBP image.');
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5 MB.');
      return;
    }
    setError('');
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  const handleAnalyze = async (e, overrideQuery = null) => {
    if (e) e.preventDefault();
    const text = overrideQuery !== null ? overrideQuery : query;
    if (!text.trim() && !file) {
      setError('Please type a medicine name or upload a medicine strip photo.');
      return;
    }
    setError('');
    setLoading(true);
    setResult(null);

    try {
      const formData = new FormData();
      if (text.trim()) formData.append('query', text.trim());
      if (file && overrideQuery === null) formData.append('image', file);

      const { data } = await api.post('/ai/medicine/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(data);
    } catch (err) {
      setError(getApiError(err, 'Unable to verify medicine right now.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6 pb-16">
      <div className="card p-6 space-y-2">
        <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
          <Pill className="w-6 h-6 text-sky-600" /> Verified Medicine Info Assistant
        </h1>
        <p className="text-sm text-slate-600">
          Look up general medicine facts from trusted public health references. Images are processed in memory and are <strong>not</strong> saved as search history.
        </p>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            Never diagnoses conditions, never recommends personalized dosages, and never tells you to stop prescribed medicine. Always ask your doctor or pharmacist.
          </span>
        </div>
      </div>

      <form onSubmit={handleAnalyze} className="card p-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="med-query" className="text-sm font-semibold text-slate-700">
            Medicine Name or Label Text
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="med-query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Paracetamol, Dolo 650, Cetirizine, ORS..."
              className="input-field !pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SAMPLE_MEDS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setQuery(m);
                  handleAnalyze(null, m);
                }}
                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-sky-50 hover:text-sky-800 text-xs font-semibold text-slate-600 border border-slate-200"
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 block">
            Or Upload Medicine Pack Photo (OCR) — optional
          </label>
          <label className="flex flex-col sm:flex-row items-center justify-center gap-3 p-5 border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 hover:border-sky-400 cursor-pointer transition-colors">
            <Upload className="w-6 h-6 text-sky-600" />
            <div className="text-center sm:text-left">
              <div className="text-sm font-semibold text-slate-800">
                {file ? file.name : 'Choose a clear photo of the medicine strip (JPEG/PNG/WEBP, max 5 MB)'}
              </div>
              <div className="text-xs text-slate-500">Processed privately in memory using local OCR.</div>
            </div>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
          </label>
          {preview && (
            <div className="flex items-center gap-3">
              <img src={preview} alt="Uploaded medicine preview" className="w-20 h-20 object-cover rounded-xl border border-slate-200" />
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setPreview('');
                }}
                className="text-xs font-semibold text-rose-700 hover:underline"
              >
                Remove image
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">{error}</div>
        )}

        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Checking verified references...
            </>
          ) : (
            <>
              <Search className="w-4 h-4" /> Verify Medicine Information
            </>
          )}
        </button>
      </form>

      {result && (
        <div className="card p-6 space-y-5">
          {result.ocr && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-700">
                OCR Extraction {result.ocr.confidence != null ? `(Confidence: ${result.ocr.confidence}%)` : ''}
              </div>
              <div className="text-slate-600 font-mono">
                {result.ocr.extractedText || 'No clear text extracted from image.'}
              </div>
            </div>
          )}

          {result.verified && result.medicine ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {result.medicine.verificationStatus}
                  </div>
                  <h2 className="text-2xl font-extrabold text-slate-900 mt-2">{result.medicine.genericName}</h2>
                  <p className="text-sm text-slate-600">
                    Active Ingredient: <strong>{result.medicine.activeIngredient}</strong> • {result.medicine.category}
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-xl self-start">
                  Match: {result.matchConfidence}
                </span>
              </div>

              {result.confirmationRequired && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                  Please confirm this medicine name matches the exact text printed on your physical pack.
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">General Approved Uses</h3>
                  <ul className="list-disc pl-4 text-sm text-slate-700 space-y-1">
                    {result.medicine.approvedUses.map((u, i) => <li key={i}>{u}</li>)}
                  </ul>
                </div>
                <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-4 space-y-2">
                  <h3 className="font-bold text-rose-900 text-sm">Important Warnings</h3>
                  <ul className="list-disc pl-4 text-sm text-rose-900 space-y-1">
                    {result.medicine.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-2">
                  <h3 className="font-bold text-amber-900 text-sm">Common Safety Precautions</h3>
                  <ul className="list-disc pl-4 text-sm text-amber-900 space-y-1">
                    {result.medicine.precautions.map((p, i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">Possible Common Side Effects</h3>
                  <ul className="list-disc pl-4 text-sm text-slate-700 space-y-1">
                    {result.medicine.commonSideEffects.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              </div>

              <div className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <span>
                  Source: <strong>{result.medicine.source}</strong> (Last checked: {result.medicine.lastChecked})
                </span>
                {result.medicine.sourceUrl && (
                  <a
                    href={result.medicine.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand-700 font-semibold hover:underline"
                  >
                    Reference <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="font-bold text-amber-900 flex items-center gap-2">
                <HelpCircle className="w-5 h-5" /> Medicine Not Verified
              </div>
              <p className="text-sm text-amber-900">{result.message}</p>
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
