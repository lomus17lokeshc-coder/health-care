import Tesseract from 'tesseract.js';
import { env } from '../config/env.js';
import { MedicineReference } from '../models/MedicineReference.js';
import { logger } from '../config/logger.js';

const SAFETY_DISCLAIMER =
  'This tool provides general educational information from verified public references only. It does NOT diagnose medical conditions, recommend personalized dosages, or advise stopping/changing prescribed medicines. Always confirm the medicine name on your physical pack and consult a qualified doctor or pharmacist.';

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function runLocalOcr(imageBuffer) {
  try {
    const result = await Tesseract.recognize(imageBuffer, 'eng', {
      logger: () => {},
    });
    const text = result?.data?.text?.trim() || '';
    const confidence = typeof result?.data?.confidence === 'number' ? Math.round(result.data.confidence) : null;
    return { success: true, text, confidence };
  } catch (err) {
    logger.warn('Tesseract OCR failed', { message: err.message });
    return { success: false, text: '', confidence: null, error: 'Could not read text clearly from the uploaded image.' };
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function matchVerifiedReference(rawText) {
  const normalized = normalizeText(rawText);
  if (!normalized || normalized.length < 3) return { match: null, candidates: [] };

  const allRefs = await MedicineReference.find({}).lean();
  const scored = [];

  for (const ref of allRefs) {
    const terms = [ref.genericName, ref.activeIngredient, ...(ref.brandAliases || [])]
      .map((t) => normalizeText(t))
      .filter((t) => t.length >= 3);

    let bestScore = 0;
    let matchedTerm = '';
    for (const term of terms) {
      if (normalized === term) {
        bestScore = 100;
        matchedTerm = term;
        break;
      }
      const wordBoundary = new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
      if (wordBoundary.test(normalized)) {
        const s = 85 + Math.min(10, term.length);
        if (s > bestScore) {
          bestScore = s;
          matchedTerm = term;
        }
      } else if (term.length >= 5 && normalized.includes(term)) {
        if (70 > bestScore) {
          bestScore = 70;
          matchedTerm = term;
        }
      } else if (normalized.length >= 4 && term.includes(normalized)) {
        if (65 > bestScore) {
          bestScore = 65;
          matchedTerm = term;
        }
      }
    }

    if (bestScore > 0) {
      scored.push({ ref, score: bestScore, matchedTerm });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    match: scored[0] || null,
    candidates: scored.slice(0, 3).map((s) => s.ref.genericName),
  };
}

async function tryOpenFdaLookup(query) {
  if (!env.ENABLE_OPENFDA_LOOKUP) return null;
  const clean = normalizeText(query);
  if (!clean || clean.length < 4 || clean.split(' ').length > 4) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const encoded = encodeURIComponent(clean);
    const url = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encoded}"+openfda.brand_name:"${encoded}"&limit=1`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const item = data?.results?.[0];
    if (!item) return null;

    const genericName = item.openfda?.generic_name?.[0] || item.openfda?.substance_name?.[0];
    if (!genericName) return null;

    const trimField = (arr) =>
      Array.isArray(arr) && arr[0] ? arr[0].replace(/\s+/g, ' ').trim().slice(0, 320) : null;

    return {
      genericName,
      brandAliases: item.openfda?.brand_name?.slice(0, 5) || [],
      activeIngredient: item.openfda?.substance_name?.[0] || genericName,
      category: item.openfda?.pharm_class_epc?.[0] || 'General Medicine (see label)',
      approvedUses: [trimField(item.indications_and_usage)].filter(Boolean),
      precautions: [trimField(item.precautions || item.general_precautions)].filter(Boolean),
      warnings: [trimField(item.warnings || item.boxed_warning)].filter(Boolean),
      commonSideEffects: [trimField(item.adverse_reactions)].filter(Boolean),
      verificationStatus: 'Verified via openFDA Public Label',
      source: 'U.S. FDA openFDA Drug Label API',
      sourceUrl: 'https://open.fda.gov/apis/drug/label/',
      lastChecked: new Date().toISOString().slice(0, 10),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function analyzeMedicineInput({ textQuery = '', imageBuffer = null }) {
  let extractedText = '';
  let ocrConfidence = null;
  let ocrAttempted = false;
  let ocrError = null;

  if (imageBuffer) {
    ocrAttempted = true;
    const ocr = await runLocalOcr(imageBuffer);
    extractedText = ocr.text;
    ocrConfidence = ocr.confidence;
    if (!ocr.success) ocrError = ocr.error;
  }

  const combinedInput = [textQuery, extractedText].filter(Boolean).join(' ').trim();

  if (!combinedInput) {
    return {
      verified: false,
      status: 'unverified',
      message:
        ocrError ||
        'No readable medicine name was detected. Please type the exact medicine name printed on the strip or upload a clearer, well-lit photo.',
      ocr: ocrAttempted ? { extractedText: '', confidence: ocrConfidence, failed: true } : null,
      disclaimer: SAFETY_DISCLAIMER,
      confirmationRequired: true,
    };
  }

  // 1) Check curated local verified database first (works 100% offline & reliably in demos)
  const local = await matchVerifiedReference(combinedInput);
  if (local.match && local.match.score >= 65) {
    const r = local.match.ref;
    return {
      verified: true,
      status: 'verified',
      confirmationRequired: ocrAttempted || local.match.score < 85,
      matchConfidence: local.match.score >= 85 ? 'High' : 'Moderate — please confirm name',
      matchedTerm: local.match.matchedTerm,
      otherPossibleMatches: local.candidates.filter((c) => c !== r.genericName),
      medicine: {
        genericName: r.genericName,
        brandAliases: r.brandAliases,
        activeIngredient: r.activeIngredient,
        category: r.category,
        approvedUses: r.approvedUses,
        precautions: r.precautions,
        warnings: r.warnings,
        commonSideEffects: r.commonSideEffects,
        verificationStatus: r.verificationStatus,
        source: r.source,
        sourceUrl: r.sourceUrl,
        lastChecked: r.lastChecked,
      },
      ocr: ocrAttempted
        ? { extractedText: extractedText.slice(0, 400), confidence: ocrConfidence, failed: !extractedText }
        : null,
      disclaimer: SAFETY_DISCLAIMER,
    };
  }

  // 2) Optional live check against public openFDA label API for direct typed names
  if (textQuery && textQuery.trim().length >= 4) {
    const fdaMatch = await tryOpenFdaLookup(textQuery.trim());
    if (fdaMatch) {
      return {
        verified: true,
        status: 'verified',
        confirmationRequired: true,
        matchConfidence: 'External public reference — confirm pack label',
        matchedTerm: textQuery.trim(),
        otherPossibleMatches: [],
        medicine: fdaMatch,
        ocr: ocrAttempted
          ? { extractedText: extractedText.slice(0, 400), confidence: ocrConfidence, failed: !extractedText }
          : null,
        disclaimer: SAFETY_DISCLAIMER,
      };
    }
  }

  // 3) Strictly refuse to guess or fabricate unknown medicines
  return {
    verified: false,
    status: 'unverified',
    message:
      'We could not verify this medicine in our trusted reference database. To keep you safe, we never guess medicine details. Please check the spelling on the strip, type the generic active ingredient name, or ask a pharmacist/doctor.',
    possibleCandidates: local.candidates,
    ocr: ocrAttempted
      ? { extractedText: extractedText.slice(0, 400), confidence: ocrConfidence, failed: !extractedText }
      : null,
    confirmationRequired: true,
    disclaimer: SAFETY_DISCLAIMER,
  };
}
