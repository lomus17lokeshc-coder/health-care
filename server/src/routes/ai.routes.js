import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { medicineImageUpload, verifyImageMagicBytes } from '../middleware/upload.js';
import { handleQueueAiQuery } from '../services/queueAiService.js';
import { analyzeMedicineInput } from '../services/medicineAiService.js';
import { MedicineReference } from '../models/MedicineReference.js';

const router = Router();

const queueChatSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a question.').max(500),
});

router.post('/queue/chat', authenticate, aiLimiter, validateBody(queueChatSchema), async (req, res, next) => {
  try {
    const result = await handleQueueAiQuery({
      user: req.user,
      message: req.validatedBody.message,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Privacy-first: medicine lookups are NOT persisted in history
router.post('/medicine/analyze', authenticate, aiLimiter, medicineImageUpload.single('image'), async (req, res, next) => {
  try {
    const textQuery = String(req.body?.query || '').trim().slice(0, 200);
    let imageBuffer = null;

    if (req.file) {
      if (!verifyImageMagicBytes(req.file.buffer)) {
        return res.status(400).json({
          error: 'The uploaded file does not appear to be a valid JPEG, PNG, or WEBP image.',
        });
      }
      imageBuffer = req.file.buffer;
    }

    if (!textQuery && !imageBuffer) {
      return res.status(400).json({
        error: 'Please enter a medicine name/label text or upload a medicine pack photo.',
      });
    }

    const result = await analyzeMedicineInput({ textQuery, imageBuffer });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/medicine/catalog', authenticate, async (_req, res, next) => {
  try {
    const meds = await MedicineReference.find({})
      .select('genericName category source')
      .sort({ genericName: 1 })
      .lean();
    res.json({ medicines: meds });
  } catch (err) {
    next(err);
  }
});

export default router;
