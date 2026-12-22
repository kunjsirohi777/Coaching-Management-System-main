const Batch = require('../models/batch');
const Enrollment = require('../models/enrollment');
const Student = require('../models/student');
const { STATUS } = require('../constants/status.constants');
const { resObject } = require('../helpers/responseStructure');

const isStaff = (payload) => ['super_admin', 'admin'].includes(payload?.role);
const getInstituteId = (payload) => payload?.instituteId || 'default';

// Helper to count active enrollments in a batch
const getActiveEnrollmentCount = async (batchId, instituteId) => {
  return Enrollment.countDocuments({
    batchId: String(batchId),
    instituteId,
    status: 'active',
  });
};

// POST /batch - Create a new batch (staff only)
exports.createBatch = async (req, res) => {
  try {
    if (!isStaff(req.payload)) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Only admin or super_admin can create batches'));
    }
    const { name, courseId, courseName, schedule, capacity, status } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).send(resObject(400, 'Batch name is required'));
    }
    const cap = Number(capacity);
    if (!Number.isFinite(cap) || cap < 1 || cap > 5000) {
      return res.status(400).send(resObject(400, 'Capacity must be a positive number between 1 and 5000'));
    }

    const instituteId = getInstituteId(req.payload);
    const existing = await Batch.findOne({ name: String(name).trim(), instituteId });
    if (existing) {
      return res.status(409).send(resObject(409, 'A batch with this name already exists'));
    }

    const batch = new Batch({
      name: String(name).trim(),
      courseId: courseId || '',
      courseName: courseName || '',
      schedule: schedule || '',
      capacity: Math.floor(cap),
      status: status || 'active',
      instituteId,
      createdBy: req.payload.email || 'system',
      createdDate: new Date().toISOString(),
    });
    await batch.save();

    return res.status(201).send(resObject(201, 'Batch created successfully', { ...batch.toObject(), enrolledCount: 0 }));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to create batch'));
  }
};

// GET /batch - List all batches with active enrollment counts
exports.listBatches = async (req, res) => {
  try {
    const instituteId = getInstituteId(req.payload);
    const batches = await Batch.find({ instituteId });
    const enriched = await Promise.all(
      batches.map(async (b) => {
        const enrolledCount = await getActiveEnrollmentCount(b._id, instituteId);
        return {
          ...b.toObject(),
          enrolledCount,
          availableSeats: Math.max(0, Number(b.capacity || 0) - enrolledCount),
        };
      })
    );
    return res.status(200).send(resObject(200, 'Batches fetched successfully', enriched));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to fetch batches'));
  }
};

// PUT /batch/:id - Update batch (including capacity limit validation)
exports.updateBatch = async (req, res) => {
  try {
    if (!isStaff(req.payload)) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Only admin or super_admin can update batches'));
    }
    const instituteId = getInstituteId(req.payload);
    const batch = await Batch.findOne({ _id: req.params.id, instituteId });
    if (!batch) {
      return res.status(404).send(resObject(404, 'Batch not found'));
    }

    const { name, courseId, courseName, schedule, capacity, status } = req.body;
    if (capacity !== undefined) {
      const cap = Number(capacity);
      if (!Number.isFinite(cap) || cap < 1) {
        return res.status(400).send(resObject(400, 'Capacity must be at least 1'));
      }
      const activeCount = await getActiveEnrollmentCount(batch._id, instituteId);
      if (cap < activeCount) {
        return res.status(400).send(
          resObject(400, `Cannot reduce capacity to ${cap}; ${activeCount} student(s) are currently enrolled`)
        );
      }
      batch.capacity = Math.floor(cap);
    }
    if (name !== undefined) batch.name = String(name).trim();
    if (courseId !== undefined) batch.courseId = courseId;
    if (courseName !== undefined) batch.courseName = courseName;
    if (schedule !== undefined) batch.schedule = schedule;
    if (status !== undefined) batch.status = status;
    batch.updatedBy = req.payload.email || 'system';
    batch.updatedDate = new Date().toISOString();

    await batch.save();
    const enrolledCount = await getActiveEnrollmentCount(batch._id, instituteId);
    return res.status(200).send(resObject(200, 'Batch updated successfully', { ...batch.toObject(), enrolledCount }));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to update batch'));
  }
};

// POST /batch/enroll - Multi-batch enrollment with capacity enforcement
exports.enrollStudent = async (req, res) => {
  try {
    if (!isStaff(req.payload)) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Only admin or super_admin can enroll students'));
    }
    const { studentId, batchId } = req.body;
    if (!studentId || !batchId) {
      return res.status(400).send(resObject(400, 'studentId and batchId are required'));
    }

    const instituteId = getInstituteId(req.payload);
    const student = await Student.findOne({ _id: String(studentId) });
    if (!student) {
      return res.status(404).send(resObject(404, 'Student not found'));
    }
    const batch = await Batch.findOne({ _id: String(batchId), instituteId });
    if (!batch) {
      return res.status(404).send(resObject(404, 'Batch not found'));
    }

    const duplicate = await Enrollment.findOne({
      studentId: String(studentId),
      batchId: String(batchId),
      instituteId,
      status: 'active',
    });
    if (duplicate) {
      return res.status(409).send(resObject(409, 'Student is already actively enrolled in this batch'));
    }

    const enrolledCount = await getActiveEnrollmentCount(batch._id, instituteId);
    if (enrolledCount >= Number(batch.capacity || 0)) {
      return res.status(400).send(
        resObject(400, `Batch "${batch.name}" is full (${enrolledCount}/${batch.capacity}). Over-enrollment is not allowed.`)
      );
    }

    const enrollment = new Enrollment({
      studentId: String(student._id),
      studentCode: student.studentId || '',
      studentName: student.studentname || student.email,
      batchId: String(batch._id),
      batchName: batch.name,
      instituteId,
      status: 'active',
      enrolledAt: new Date().toISOString(),
      enrolledBy: req.payload.email || 'system',
      history: [
        {
          action: 'enrolled',
          batchId: String(batch._id),
          batchName: batch.name,
          timestamp: new Date().toISOString(),
          by: req.payload.email || 'system',
          note: 'Initial enrollment',
        },
      ],
    });
    await enrollment.save();

    return res.status(201).send(resObject(201, 'Student enrolled successfully', enrollment.toObject()));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Enrollment failed'));
  }
};

// POST /batch/transfer - Transfer student between batches preserving history
exports.transferStudent = async (req, res) => {
  try {
    if (!isStaff(req.payload)) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Only admin or super_admin can transfer students'));
    }
    const { enrollmentId, targetBatchId, reason } = req.body;
    if (!enrollmentId || !targetBatchId) {
      return res.status(400).send(resObject(400, 'enrollmentId and targetBatchId are required'));
    }

    const instituteId = getInstituteId(req.payload);
    const enrollment = await Enrollment.findOne({ _id: String(enrollmentId), instituteId });
    if (!enrollment) {
      return res.status(404).send(resObject(404, 'Enrollment record not found'));
    }
    if (enrollment.status !== 'active') {
      return res.status(400).send(resObject(400, 'Only active enrollments can be transferred'));
    }
    if (String(enrollment.batchId) === String(targetBatchId)) {
      return res.status(400).send(resObject(400, 'Target batch must be different from the current batch'));
    }

    const targetBatch = await Batch.findOne({ _id: String(targetBatchId), instituteId });
    if (!targetBatch) {
      return res.status(404).send(resObject(404, 'Target batch not found'));
    }

    const targetCount = await getActiveEnrollmentCount(targetBatch._id, instituteId);
    if (targetCount >= Number(targetBatch.capacity || 0)) {
      return res.status(400).send(
        resObject(400, `Target batch "${targetBatch.name}" is full (${targetCount}/${targetBatch.capacity}).`)
      );
    }

    const duplicate = await Enrollment.findOne({
      studentId: String(enrollment.studentId),
      batchId: String(targetBatchId),
      instituteId,
      status: 'active',
    });
    if (duplicate) {
      return res.status(409).send(resObject(409, 'Student is already actively enrolled in the target batch'));
    }

    const now = new Date().toISOString();
    const prevBatchId = enrollment.batchId;
    const prevBatchName = enrollment.batchName;

    // Preserve history on the old record and mark as transferred
    enrollment.status = 'transferred';
    enrollment.transferredAt = now;
    enrollment.history = [
      ...(enrollment.history || []),
      {
        action: 'transferred_out',
        fromBatchId: prevBatchId,
        fromBatchName: prevBatchName,
        toBatchId: String(targetBatch._id),
        toBatchName: targetBatch.name,
        timestamp: now,
        by: req.payload.email || 'system',
        note: reason || 'Batch transfer',
      },
    ];
    await enrollment.save();

    // Create new active enrollment linked to prior history
    const newEnrollment = new Enrollment({
      studentId: enrollment.studentId,
      studentCode: enrollment.studentCode,
      studentName: enrollment.studentName,
      batchId: String(targetBatch._id),
      batchName: targetBatch.name,
      instituteId,
      status: 'active',
      enrolledAt: now,
      enrolledBy: req.payload.email || 'system',
      previousEnrollmentId: String(enrollment._id),
      history: [
        ...(enrollment.history || []),
        {
          action: 'transferred_in',
          fromBatchId: prevBatchId,
          fromBatchName: prevBatchName,
          toBatchId: String(targetBatch._id),
          toBatchName: targetBatch.name,
          timestamp: now,
          by: req.payload.email || 'system',
          note: reason || 'Batch transfer',
        },
      ],
    });
    await newEnrollment.save();

    return res.status(200).send(
      resObject(200, `Transferred from "${prevBatchName}" to "${targetBatch.name}"`, {
        previousEnrollment: enrollment.toObject(),
        newEnrollment: newEnrollment.toObject(),
      })
    );
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Transfer failed'));
  }
};

// GET /batch/enrollments - List enrollments (filtered by studentId, batchId, status)
exports.listEnrollments = async (req, res) => {
  try {
    const instituteId = getInstituteId(req.payload);
    const query = { instituteId };

    if (!isStaff(req.payload)) {
      const me = await Student.findOne({ email: req.payload.email });
      if (!me) return res.status(200).send(resObject(200, 'No enrollments found', []));
      query.studentId = String(me._id);
    } else if (req.query.studentId) {
      query.studentId = String(req.query.studentId);
    }

    if (req.query.batchId) query.batchId = String(req.query.batchId);
    if (req.query.status) query.status = String(req.query.status);

    const enrollments = await Enrollment.find(query);
    return res.status(200).send(resObject(200, 'Enrollments fetched successfully', enrollments.map((e) => e.toObject())));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to fetch enrollments'));
  }
};
