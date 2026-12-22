const studentSchema = require("../models/student");
const student = require("../models/student");
const jwt = require('jsonwebtoken');
const { encryptString, matchText, decryptString } = require("../helpers/security");
const { resObject } = require("../helpers/responseStructure");
const { checkFieldsExist, extractFields, filterObject } = require("../utils/objectDestructure");
const { requiredFields, expectedFields } = require("../constants/fields.constants");
const { excludeFields } = require("../constants/query.constants");
const { general } = require("../constants/message.constants");
const { STATUS } = require("../constants/status.constants");
const { sendEmail, emailTemplates } = require("../services/emailService");




// get all student
exports.getStudent = (req, res, next) => {
    studentSchema.find({ role: "student", recStatus: { $ne: 'In_Active' } })
        .select(excludeFields.general)
        .then(result => {
            res.status(STATUS.success).send(resObject(STATUS.success, general.allStudents, result));
        })
        .catch(err => {
            console.log(err);
            res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, err));
            next()
        });
};

// Total Active Student count
exports.studentsRecStatus = async (req, res, next) => {
    try {
        const totalStudents = await studentSchema.countDocuments({ role: "student" });
        const activeStudents = await studentSchema.countDocuments({ role: "student", recStatus: 'active' });
        const deActiveStudents = await studentSchema.countDocuments({ role: "student", recStatus: 'In_Active' });
        const completedStudents = await studentSchema.countDocuments({ role: "student", recStatus: 'courseCompleted' });
        res.status(STATUS.success).send(resObject(STATUS.success, general.activeStudents, { total: totalStudents, active: activeStudents, inActive: deActiveStudents, completed: completedStudents }));
    } catch (error) {
        console.error(error);
        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, "Error", error));
        next();
    }
};


//get single student
exports.getSinglestudent = async (req, res, next) => {
    if (req.params.id === "qualification") {
        return
    }
    studentSchema.findById(req.params.id)
        .select(excludeFields.general).lean()
        .then(result => {
            const decryptedPassword = decryptString(result.password);
            const response = { ...result, password: decryptedPassword }
            res.status(STATUS.success).send(resObject(STATUS.success, general.singleStudent, response));
        })
        .catch(err => {
            console.error(err);
            res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, err))
            next()
        });
};


// register student
exports.registerStudent = async (req, res, next) => {

    // Validate that required fields are present
    if (!checkFieldsExist(req.body, requiredFields.studentRegistration)) {
        return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, general.missingParameters));
    }

    let params = extractFields(req.body, expectedFields.studentRegistration);
    params = filterObject(params)

    try {
        // Check for duplicate email
        const existingEmail = await studentSchema.findOne({ email: req.body.email });
        if (existingEmail) {
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, 'Email already exists'));
        }

        // Check for duplicate phone number
        const existingPhone = await studentSchema.findOne({ phoneNumber: req.body.phoneNumber });
        if (existingPhone) {
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, 'Phone number already exists'));
        }

        // Check for duplicate student ID
        const existingStudentId = await studentSchema.findOne({ studentId: req.body.studentId });
        if (existingStudentId) {
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, 'Student ID already exists'));
        }

        const newStudent = new studentSchema({
            ...params,
            password: encryptString(req.body.password),
            createdBy: req.payload?.email || 'self-registration',
            createdDate: new Date(),
        });

        await newStudent.save();
        const savedStudent = await studentSchema.findById(newStudent._id).select(excludeFields.general);

        // Generate JWT token for auto-login
        const tokenPayload = {
            gender: savedStudent.gender,
            studentId: savedStudent.studentId,
            phoneNumber: savedStudent.phoneNumber,
            address: savedStudent.address,
            dateOfBirth: savedStudent.dateOfBirth,
            dateOfJoining: savedStudent.dateOfJoining,
            email: savedStudent.email,
            selectCourse: savedStudent.selectCourse,
            highestQualification: savedStudent.highestQualification,
            role: savedStudent.role
        };
        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET || "secret_key", { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

        // Send welcome email (non-blocking)
        if (savedStudent.notificationSettings?.email) {
            const template = emailTemplates.studentRegistration(savedStudent.studentname);
            sendEmail(savedStudent.email, template.subject, template.html).catch(err => {
                console.error('Failed to send welcome email:', err);
            });
        }

        res.status(STATUS.created).send(resObject(STATUS.created, general.studentCreated, { token, ...savedStudent.toObject() }));

    } catch (error) {
        console.error('Registration error:', error);

        // Handle Mongoose validation errors
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, messages.join(', ')));
        }

        // Handle duplicate key errors
        if (error.code === 11000) {
            const field = Object.keys(error.keyPattern)[0];
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, `${field} already exists`));
        }

        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, 'Failed to register student', error.message))
    }
};


// delete student
exports.deleteStudent = async (req, res, next) => {

    studentSchema.findByIdAndUpdate({ _id: req.params.id }, { recStatus: 'In_Active' }, { new: true })
        .select(excludeFields.general)
        .then(result => {
            res.status(STATUS.Success).send(resObject(STATUS.Success, general.deleteStudent, result));
        })
        .catch(err => {

            res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, err))
            next()
        });
};

// update student
exports.updateStudent = async (req, res, next) => {
    // const password = req.body.password;
    const studentId = req.body._id;
    // Validate that required fields are present
    if (!checkFieldsExist(req.body, requiredFields.studentRegistration)) {
        return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, general.missingParameters));
    }

    let extractedFields = extractFields(req.body, expectedFields.studentRegistration);
    extractedFields = filterObject(extractedFields)

    try {

        let params = {
            ...extractedFields,
            password: encryptString(req.body.password),
            updatedBy: req.payload?.email,
            updatedDate: new Date(),
        }

        await studentSchema.findOneAndUpdate(
            { _id: studentId },
            {
                $set: params
            },

        ).select(excludeFields.general) // Exclude specified fields
            .exec();

        res.status(STATUS.Success).send(resObject(STATUS.Success, general.studentUpdated, params));

    } catch (error) {
        console.error(error);
        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, error))
        next()
    }
};



// Login Page
exports.loginStudent = (req, res, next) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const inputPassword = String(req.body.password || '');
    if (!email || !inputPassword) {
        return res.status(STATUS.badRequest).send(resObject(STATUS.unauthorized, general.requiredFields));
    }
    student.findOne({ email: email })
        .exec()
        .then(studentData => {
            if (!studentData) {
                return res.status(STATUS.badRequest).send(resObject(STATUS.unauthorized, general.notExists));
            }

            if (!matchText(inputPassword, studentData.password)) {
                return res.status(STATUS.badRequest).send(resObject(STATUS.unauthorized, general.incorrectPassword))
            }

            const params = {
                gender: studentData.gender,
                studentId: studentData.studentId,
                phoneNumber: studentData.phoneNumber,
                address: studentData.address,
                dateOfBirth: studentData.dateOfBirth,
                dateOfJoining: studentData.dateOfJoining,
                email: studentData.email,
                password: studentData.password,
                aadharCard: studentData.aadharCard,
                panCard: studentData.panCard,
                selectCourse: studentData.selectCourse,
                highestQualification: studentData.highestQualification,
                role: studentData.role,
                creatoremail: studentData.createdBy // Include the creator field here
            }
            const token = jwt.sign(params, process.env.JWT_SECRET || "secret_key", {
                expiresIn: process.env.JWT_EXPIRES_IN || '7d'
            });

            const { __v, password, createdBy, createdDate, ...sanitizedStudentData } = studentData.toObject();

            res.status(STATUS.Success).send(resObject(STATUS.Success, general.login, { token, ...sanitizedStudentData }));
        })
        .catch(err => {
            console.log(err);
            res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, err))
        });
};

// get students by highest qualification
exports.studentsQualification = (req, res) => {
    const qualifications = require("../constants/qualifications.json")
    res.status(STATUS.success).send(resObject(STATUS.Success, general.studentsByQualification, qualifications));
};

// Update notification settings
exports.updateNotificationSettings = async (req, res) => {
    try {
        const { email, push } = req.body;
        const studentEmail = req.payload?.email;

        const updatedStudent = await studentSchema.findOneAndUpdate(
            { email: studentEmail },
            {
                $set: {
                    'notificationSettings.email': email,
                    'notificationSettings.push': push
                }
            },
            { new: true }
        ).select(excludeFields.general);

        res.status(STATUS.Success).send(resObject(STATUS.Success, 'Settings updated', updatedStudent));
    } catch (error) {
        console.error(error);
        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, error));
    }
};

// Change password
exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const studentEmail = req.payload?.email;

        const student = await studentSchema.findOne({ email: studentEmail });
        if (!student) {
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, 'Student not found'));
        }

        if (!matchText(currentPassword, student.password)) {
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, 'Current password is incorrect'));
        }

        student.password = encryptString(newPassword);
        student.updatedBy = studentEmail;
        student.updatedDate = new Date();
        await student.save();

        res.status(STATUS.Success).send(resObject(STATUS.Success, 'Password changed successfully'));
    } catch (error) {
        console.error(error);
        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, error));
    }
};

// Get current user profile
exports.getCurrentProfile = async (req, res) => {
    try {
        const studentEmail = req.payload?.email;
        const student = await studentSchema.findOne({ email: studentEmail }).select(excludeFields.general);
        
        if (!student) {
            return res.status(STATUS.badRequest).send(resObject(STATUS.badRequest, 'Student not found'));
        }

        res.status(STATUS.Success).send(resObject(STATUS.Success, 'Profile retrieved', student));
    } catch (error) {
        console.error(error);
        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, error));
    }
};

// Refresh token endpoint
exports.refreshToken = async (req, res) => {
    try {
        const studentEmail = req.payload?.email;
        const student = await studentSchema.findOne({ email: studentEmail });
        
        if (!student) {
            return res.status(STATUS.unauthorized).send(resObject(STATUS.unauthorized, 'Invalid token'));
        }

        const params = {
            gender: student.gender,
            studentId: student.studentId,
            phoneNumber: student.phoneNumber,
            address: student.address,
            dateOfBirth: student.dateOfBirth,
            dateOfJoining: student.dateOfJoining,
            email: student.email,
            selectCourse: student.selectCourse,
            highestQualification: student.highestQualification,
            role: student.role
        };

        const newToken = jwt.sign(params, process.env.JWT_SECRET || "secret_key", {
            expiresIn: process.env.JWT_EXPIRES_IN || '7d'
        });

        res.status(STATUS.Success).send(resObject(STATUS.Success, 'Token refreshed', { token: newToken }));
    } catch (error) {
        console.error(error);
        res.status(STATUS.internalServerError).send(resObject(STATUS.internalServerError, general.internalServerError, error));
    }
};