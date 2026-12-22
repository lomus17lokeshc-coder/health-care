import { Router } from 'express';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { getDepartmentQueueSnapshot } from '../services/tokenService.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const departments = await Department.find({ isActive: true }).sort({ name: 1 }).lean();
    const result = [];
    for (const d of departments) {
      const snap = await getDepartmentQueueSnapshot(d._id);
      result.push({
        id: d._id,
        name: d.name,
        code: d.code,
        description: d.description,
        floor: d.floor,
        roomNumber: d.roomNumber,
        avgConsultationMinutes: d.avgConsultationMinutes,
        openHours: d.openHours,
        waitingCount: snap?.waitingCount || 0,
        currentServingToken: snap?.currentServingToken || null,
        activeDoctors: snap?.doctors || [],
      });
    }
    res.json({ departments: result });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/doctors', async (req, res, next) => {
  try {
    const doctors = await User.find({
      departmentId: req.params.id,
      role: 'doctor',
      isActive: true,
    })
      .select('name specialty roomNumber availabilityStatus')
      .lean();
    res.json({
      doctors: doctors.map((d) => ({
        id: d._id,
        name: d.name,
        specialty: d.specialty,
        roomNumber: d.roomNumber,
        availabilityStatus: d.availabilityStatus,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
