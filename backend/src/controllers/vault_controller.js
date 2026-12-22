const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const jwt = require('jsonwebtoken');
const Student = require('../models/student');
const DocumentModel = require('../models/document');
const Enrollment = require('../models/enrollment');
const { encryptString } = require('../helpers/security');
const { STATUS } = require('../constants/status.constants');
const { resObject } = require('../helpers/responseStructure');

const VAULT_DIR = path.join(__dirname, '..', '..', 'data', 'vault');
if (!fs.existsSync(VAULT_DIR)) {
  fs.mkdirSync(VAULT_DIR, { recursive: true });
}

const isStaff = (payload) => ['super_admin', 'admin'].includes(payload?.role);
const getInstituteId = (payload) => payload?.instituteId || 'default';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
]);
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

// =============================================================================
// 1. DIGITAL ID CARDS (QR code linking to secure student profile)
// =============================================================================
exports.getStudentIdCard = async (req, res) => {
  try {
    const student = await Student.findById(req.params.studentId);
    if (!student) {
      return res.status(404).send(resObject(404, 'Student not found'));
    }

    // RBAC: students can only view their own ID card
    if (!isStaff(req.payload) && student.email !== req.payload.email) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Access denied to another student ID card'));
    }

    const secret = process.env.JWT_SECRET || 'secret_key';
    const profileToken = jwt.sign(
      { studentId: String(student._id), studentCode: student.studentId, type: 'id_card' },
      secret,
      { expiresIn: '365d' }
    );

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const profileUrl = `${frontendUrl}/profile?idToken=${encodeURIComponent(profileToken)}`;

    const qrCodeDataUrl = await QRCode.toDataURL(profileUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 220,
      color: { dark: '#141414', light: '#e8cfa9' },
    });

    const activeEnrollments = await Enrollment.find({
      studentId: String(student._id),
      status: 'active',
    });

    return res.status(200).send(
      resObject(200, 'Digital ID card generated', {
        student: {
          _id: student._id,
          studentname: student.studentname,
          studentId: student.studentId,
          email: student.email,
          phoneNumber: student.phoneNumber,
          selectCourse: student.selectCourse,
          recStatus: student.recStatus,
          dateOfJoining: student.dateOfJoining,
          highestQualification: student.highestQualification,
          role: student.role,
        },
        batches: activeEnrollments.map((e) => e.batchName),
        profileUrl,
        qrCodeDataUrl,
        issuedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to generate ID card'));
  }
};

// Public/token-verified endpoint for scanning the QR code
exports.verifyIdCardToken = async (req, res) => {
  try {
    const token = req.query.token;
    if (!token) return res.status(400).send(resObject(400, 'Missing ID card token'));

    const secret = process.env.JWT_SECRET || 'secret_key';
    const decoded = jwt.verify(token, secret);
    if (decoded.type !== 'id_card') {
      return res.status(401).send(resObject(401, 'Invalid ID card token'));
    }

    const student = await Student.findById(decoded.studentId);
    if (!student) return res.status(404).send(resObject(404, 'Student not found'));

    return res.status(200).send(
      resObject(200, 'Student verified', {
        studentname: student.studentname,
        studentId: student.studentId,
        recStatus: student.recStatus,
        selectCourse: student.selectCourse,
        dateOfJoining: student.dateOfJoining,
      })
    );
  } catch (err) {
    return res.status(401).send(resObject(401, 'Invalid or expired ID card token'));
  }
};

// =============================================================================
// 2. BULK CSV IMPORT (validation, duplicate detection, error reporting)
// =============================================================================
exports.bulkImportStudents = async (req, res) => {
  try {
    if (!isStaff(req.payload)) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Only admin or super_admin can import students'));
    }

    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).send(resObject(400, 'No student rows provided for import'));
    }
    if (rows.length > 1000) {
      return res.status(400).send(resObject(400, 'Maximum 1000 rows per import batch'));
    }

    const existingStudents = await Student.find({});
    const existingEmails = new Set(existingStudents.map((s) => String(s.email || '').toLowerCase()));
    const existingPhones = new Set(existingStudents.map((s) => String(s.phoneNumber || '').trim()));
    const existingIds = new Set(existingStudents.map((s) => String(s.studentId || '').trim()));

    const batchEmails = new Set();
    const batchPhones = new Set();
    const imported = [];
    const errors = [];
    const validQualifications = new Set(['ssc', 'hsc', 'bachelors', 'masters', 'phd']);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      const rowNumber = i + 1;
      const email = String(row.email || '').trim().toLowerCase();
      const studentname = String(row.studentname || '').trim();
      const phoneNumber = String(row.phoneNumber || '').replace(/\D/g, '');
      const qualification = String(row.highestQualification || 'bachelors').trim().toLowerCase();
      const gender = String(row.gender || 'other').trim().toLowerCase();

      if (!studentname) {
        errors.push({ row: rowNumber, email, error: 'Missing required field: studentname' });
        continue;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNumber, email, error: 'Invalid or missing email address' });
        continue;
      }
      if (!phoneNumber || phoneNumber.length !== 10) {
        errors.push({ row: rowNumber, email, error: 'phoneNumber must be exactly 10 digits' });
        continue;
      }
      if (existingEmails.has(email) || batchEmails.has(email)) {
        errors.push({ row: rowNumber, email, error: 'Duplicate email address' });
        continue;
      }
      if (existingPhones.has(phoneNumber) || batchPhones.has(phoneNumber)) {
        errors.push({ row: rowNumber, email, error: 'Duplicate phone number' });
        continue;
      }

      let studentId = String(row.studentId || '').trim();
      if (!studentId || studentId.length !== 8 || existingIds.has(studentId)) {
        do {
          studentId = 'ST' + crypto.randomBytes(3).toString('hex').toUpperCase();
        } while (existingIds.has(studentId));
      }

      const newStudent = new Student({
        studentname,
        studentId,
        gender,
        phoneNumber,
        address: String(row.address || 'N/A').trim(),
        dateOfBirth: String(row.dateOfBirth || '2000-01-01').trim(),
        dateOfJoining: String(row.dateOfJoining || new Date().toISOString().split('T')[0]).trim(),
        email,
        password: encryptString(String(row.password || 'Welcome123')),
        highestQualification: validQualifications.has(qualification) ? qualification : 'bachelors',
        selectCourse: String(row.selectCourse || '').trim(),
        role: 'student',
        recStatus: 'active',
        createdBy: req.payload.email || 'csv_import',
        createdDate: new Date().toISOString(),
      });

      await newStudent.save();
      existingEmails.add(email);
      existingPhones.add(phoneNumber);
      existingIds.add(studentId);
      batchEmails.add(email);
      batchPhones.add(phoneNumber);
      imported.push({ _id: newStudent._id, studentId, studentname, email });
    }

    return res.status(200).send(
      resObject(200, `Import complete: ${imported.length} imported, ${errors.length} failed`, {
        importedCount: imported.length,
        errorCount: errors.length,
        imported,
        errors,
      })
    );
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Bulk CSV import failed'));
  }
};

// =============================================================================
// 3. DOCUMENT VAULT (upload, list, view/download, delete)
// =============================================================================
exports.uploadDocument = async (req, res) => {
  try {
    const { studentId, title, category, fileName, mimeType, base64Data } = req.body;
    if (!studentId || !title || !fileName || !mimeType || !base64Data) {
      return res.status(400).send(resObject(400, 'studentId, title, fileName, mimeType, and base64Data are required'));
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).send(resObject(404, 'Student not found'));
    }

    if (!isStaff(req.payload) && student.email !== req.payload.email) {
      return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Access denied to upload documents for this student'));
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return res.status(400).send(resObject(400, 'Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, TXT'));
    }

    const cleanBase64 = String(base64Data).includes(',') ? String(base64Data).split(',')[1] : String(base64Data);
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0) {
      return res.status(400).send(resObject(400, 'Empty file content'));
    }
    if (buffer.length > MAX_FILE_BYTES) {
      return res.status(400).send(resObject(400, 'File exceeds maximum allowed size of 5 MB'));
    }

    const safeExt = path.extname(path.basename(fileName)).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
    const storedName = `${crypto.randomBytes(12).toString('hex')}${safeExt}`;
    const storedPath = path.join(VAULT_DIR, storedName);
    fs.writeFileSync(storedPath, buffer);

    const doc = new DocumentModel({
      studentId: String(student._id),
      studentName: student.studentname,
      title: String(title).trim(),
      category: ['marksheet', 'id_proof', 'certificate', 'other'].includes(category) ? category : 'other',
      originalName: path.basename(fileName),
      storedName,
      mimeType,
      sizeBytes: buffer.length,
      instituteId: getInstituteId(req.payload),
      uploadedBy: req.payload.email || 'system',
      uploadedAt: new Date().toISOString(),
    });
    await doc.save();

    return res.status(201).send(resObject(201, 'Document uploaded successfully', doc.toObject()));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Document upload failed'));
  }
};

exports.listDocuments = async (req, res) => {
  try {
    const instituteId = getInstituteId(req.payload);
    const query = { instituteId };

    if (!isStaff(req.payload)) {
      const me = await Student.findOne({ email: req.payload.email });
      if (!me) return res.status(200).send(resObject(200, 'No documents found', []));
      query.studentId = String(me._id);
    } else if (req.query.studentId) {
      query.studentId = String(req.query.studentId);
    }

    const docs = await DocumentModel.find(query);
    return res.status(200).send(resObject(200, 'Documents fetched successfully', docs.map((d) => d.toObject())));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to fetch documents'));
  }
};

exports.downloadDocument = async (req, res) => {
  try {
    const doc = await DocumentModel.findById(req.params.id);
    if (!doc) return res.status(404).send(resObject(404, 'Document not found'));

    if (!isStaff(req.payload)) {
      const me = await Student.findOne({ email: req.payload.email });
      if (!me || String(me._id) !== String(doc.studentId)) {
        return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Access denied'));
      }
    }

    const fullPath = path.join(VAULT_DIR, path.basename(doc.storedName));
    if (!fs.existsSync(fullPath)) {
      return res.status(404).send(resObject(404, 'File missing from vault storage'));
    }

    const buffer = fs.readFileSync(fullPath);
    return res.status(200).send(
      resObject(200, 'Document retrieved', {
        ...doc.toObject(),
        base64Data: `data:${doc.mimeType};base64,${buffer.toString('base64')}`,
      })
    );
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to download document'));
  }
};

exports.deleteDocument = async (req, res) => {
  try {
    const doc = await DocumentModel.findById(req.params.id);
    if (!doc) return res.status(404).send(resObject(404, 'Document not found'));

    if (!isStaff(req.payload)) {
      const me = await Student.findOne({ email: req.payload.email });
      if (!me || String(me._id) !== String(doc.studentId)) {
        return res.status(STATUS.forbidden).send(resObject(STATUS.forbidden, 'Access denied'));
      }
    }

    const fullPath = path.join(VAULT_DIR, path.basename(doc.storedName));
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }

    await DocumentModel.findByIdAndDelete(doc._id);
    return res.status(200).send(resObject(200, 'Document deleted successfully'));
  } catch (err) {
    return res.status(500).send(resObject(500, err.message || 'Failed to delete document'));
  }
};
