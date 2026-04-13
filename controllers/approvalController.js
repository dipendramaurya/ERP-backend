import Approval from '../models/approvalModel.js';
import User from '../models/userModel.js'; 
import { createAuditLog } from "../services/auditLogService.js";
import { sendEmail } from "../config/brevo.js";
import StudentPayment from "../models/studentPaymentModel.js";
import Student from "../models/studentModel.js";
import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";
// 🔹 IMPORT: Fee Ledger ke liye asli model
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js"; 

/**
 * @desc    Create a new approval request & Send OTP to ADMIN via Brevo
 * @route   POST /api/approvals
 */
export const createApprovalRequest = async (req, res) => {
    try {
        const { 
            targetStudents, 
            module, 
            actionType, 
            payload, 
            reason 
        } = req.body;

        console.log(`--- 🚀 NEW APPROVAL REQUEST: ${module} ---`);
        
        // --- DYNAMIC TARGET STUDENT INFERENCE & CORRECTION ---
        let finalTargetStudents = targetStudents || [];

        // 🚨 CRITICAL FIX: Fee Ledger ke liye targetStudents ko Student ID se overwrite karna
        if (module?.toLowerCase().includes('fee') || module === 'FeeLedger') {
            console.log("🕵️ FeeLedger detected. Overriding targetStudents with actual Student ID...");
            
            // Sabse pehle payload.newData.student_id check karo (Best source)
            const payloadStudentId = payload?.newData?.student_id || payload?.student_id || payload?.studentId;
            
            if (payloadStudentId && String(payloadStudentId).length === 24) {
                finalTargetStudents = [String(payloadStudentId)];
                console.log("✅ FIXED: Using Student ID from payload:", payloadStudentId);
            } 
            // Agar payload mein student_id nahi hai, toh Ledger ID se DB lookup karo
            else {
                const ledgerId = payload?.ledgerId || payload?._id || payload?.oldData?._id;
                if (ledgerId && String(ledgerId).length === 24) {
                    const ledgerDoc = await StudentFeeInstallment.findById(ledgerId);
                    if (ledgerDoc && ledgerDoc.student_id) {
                        finalTargetStudents = [String(ledgerDoc.student_id)];
                        console.log("✅ FIXED: Fetched Student ID from DB via Ledger ID.");
                    }
                }
            }
        } 
        // Baaki modules ke liye agar empty hai toh fallback
        else if (finalTargetStudents.length === 0) {
            const potentialId = payload?.studentId || payload?.student_id || payload?._id || payload?.oldData?._id;
            if (potentialId && potentialId.length === 24) {
                finalTargetStudents = [potentialId];
                console.log("✅ Fallback: ID picked from payload.");
            }
        }

        // 1. Validation
        if (!finalTargetStudents || finalTargetStudents.length === 0 || !finalTargetStudents[0]) {
            console.error("❌ Validation Failed: No target student found.");
            return res.status(400).json({ 
                success: false, 
                message: "Please select at least one student for this request." 
            });
        }

        // --- FETCH ADMIN DETAILS ---
        const adminUser = await User.findOne({ role: 'Admin' });

        if (!adminUser) {
            return res.status(404).json({
                success: false,
                message: "System Administrator not found. Cannot process approval."
            });
        }

        // --- OTP GENERATION LOGIC ---
        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        // 2. Save Request to Database
        const newRequest = new Approval({
            requestedBy: req.user._id, 
            targetStudents: finalTargetStudents,
            module,
            actionType,
            payload,
            reason,
            approvalOTP: otp,
            otpExpires: otpExpires
        });

        const savedRequest = await newRequest.save();
        console.log("💾 Request saved with targetStudents:", finalTargetStudents);

        // --- SEND EMAIL NOTIFICATION TO ADMIN VIA BREVO ---
        const emailSubject = `🚨 Approval Required: ${actionType} - LBS ERP`;
        const requesterName = req.user.name || "Staff Member";
        
        const emailHtml = `
            <div style="font-family: sans-serif; padding: 20px; color: #333; border: 1px solid #ddd; border-radius: 8px;">
                <h2 style="color: #d9534f;">LBS Admissions ERP - Security Authorization</h2>
                <p>Hello <strong>${adminUser.name}</strong>,</p>
                <p>A sensitive request has been initiated by <strong>${requesterName}</strong>.</p>
                
                <div style="background-color: #f8f9fa; padding: 15px; border-left: 4px solid #d9534f; margin: 20px 0;">
                    <p style="margin: 5px 0;"><strong>Module:</strong> ${module}</p>
                    <p style="margin: 5px 0;"><strong>Action:</strong> ${actionType}</p>
                    <p style="margin: 5px 0;"><strong>Reason:</strong> ${reason}</p>
                </div>
                
                <p>Please provide the following OTP to the requester if you approve of this action:</p>
                <h1 style="background: #333; color: #fff; padding: 10px; display: inline-block; letter-spacing: 5px; border-radius: 4px;">${otp}</h1>
                
                <p style="font-size: 0.9em; color: #666;">This OTP will expire in 10 minutes.</p>
                <hr style="border: 0; border-top: 1px solid #eee;" />
                <p style="font-size: 0.8em; color: #999;">Security Alert: This is a restricted system action. Authorized personnel only.</p>
            </div>
        `;

        try {
            await sendEmail(adminUser.email, emailSubject, emailHtml);
            console.log(`[Email] OTP sent to ADMIN: ${adminUser.email}`);
        } catch (mailErr) {
            console.error("<<<< ERROR: BREVO EMAIL FAILED >>>>", mailErr.message);
        }

        // 3. AUDIT LOGGING
        try {
            await createAuditLog({
                userId: req.user._id,
                userName: req.user.name, 
                moduleName: module.toUpperCase(), 
                actionPerformed: `New ${actionType} request initiated for ${module}. OTP sent to Admin. Reason: ${reason}`,
                ipAddress: req.ip,
            });
        } catch (err) {
            console.error("[Audit] Log failed:", err.message);
        }

        res.status(201).json({ 
            success: true, 
            message: 'Approval request submitted. OTP has been sent to the Administrator.',
            approvalId: savedRequest._id 
        });
    } catch (error) {
        console.error("[Controller] Critical Error:", error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Verify OTP & Execute Action
 * @route   POST /api/approvals/verify
 */
export const verifyAndExecuteApproval = async (req, res) => {
    try {
        const { approvalId, otp } = req.body;
        console.log(`--- 🔑 VERIFYING OTP for ID: ${approvalId} ---`);

        const request = await Approval.findById(approvalId);

        if (!request) return res.status(404).json({ success: false, message: "Approval request not found." });
        if (request.status !== 'PENDING') return res.status(400).json({ success: false, message: "Already processed." });
        if (request.approvalOTP !== otp) return res.status(400).json({ success: false, message: "Invalid OTP." });
        if (new Date() > request.otpExpires) return res.status(400).json({ success: false, message: "OTP expired." });

        let executionMessage = "Action approved successfully.";
        const normalizedModule = request.module?.toLowerCase().trim();

        // --- PAYLOAD CLEANING ---
        const rawData = request.payload?.newData || request.payload;
        const oldData = request.payload?.oldData || {};
        const cleanedFields = {};

        const normalizeValue = (value) => {
            if (value === "" || value === null || value === undefined) return "";
            if (typeof value === 'object') {
                if (value?._id) return String(value._id);
                try { return JSON.stringify(value); } catch { return String(value); }
            }
            return String(value);
        };

        if (rawData && typeof rawData === 'object') {
            Object.keys(rawData).forEach(key => {
                const rawValue = rawData[key];
                if (rawValue === "" || rawValue === null || rawValue === undefined) return;
                const oldValue = oldData[key];
                if (normalizeValue(rawValue) === normalizeValue(oldValue)) return;
                cleanedFields[key] = rawValue;
            });
        }

        // --- DYNAMIC EXECUTION ---
        let entityId = null;
        let studentNameForLog = "Unknown Student";

        const fetchStudentName = async (id) => {
            if (!id) return "Unknown Student";
            const student = await Student.findById(id);
            return student ? student.full_name : "Unknown Student";
        };

        // 1. PAYMENT MODULE
        if (normalizedModule === 'payment' || normalizedModule === 'payments') {
            const paymentId = request.payload?.paymentId || request.payload?._id || request.payload?.oldData?._id;
            entityId = paymentId;
            const paymentRecord = await StudentPayment.findById(paymentId);
            if (paymentRecord) studentNameForLog = await fetchStudentName(paymentRecord.studentId);

            if (request.actionType === 'DELETE') {
                await StudentPayment.findByIdAndDelete(paymentId);
                executionMessage = "Payment record deleted successfully.";
            } else if (request.actionType === 'UPDATE') {
                await StudentPayment.findByIdAndUpdate(paymentId, { $set: cleanedFields });
                executionMessage = "Payment record updated successfully.";
            }
        }

        // 2. SOURCE ATTRIBUTION MODULE
        else if (normalizedModule === 'source attribution') {
            const attributionId = request.payload?.sourceAttributionId || request.payload?.oldData?._id;
            entityId = attributionId;
            const attrRecord = await StudentSourceAttribution.findById(attributionId);
            if (attrRecord) studentNameForLog = await fetchStudentName(attrRecord.studentId);
            await StudentSourceAttribution.findByIdAndUpdate(attributionId, { $set: cleanedFields });
            executionMessage = "Source attribution updated successfully.";
        }

        // 3. 🚨 FEE LEDGER MODULE
        else if (normalizedModule === 'fee ledger' || normalizedModule.includes('fee')) {
            console.log("✅ FEE LEDGER BLOCK DETECTED");
            const ledgerId = request.payload?.ledgerId || request.payload?._id || request.payload?.oldData?._id;
            entityId = ledgerId;
            
            if (!ledgerId) {
                return res.status(400).json({ success: false, message: "Ledger id is missing." });
            }

            const ledgerRecord = await StudentFeeInstallment.findById(ledgerId);
            if (ledgerRecord) {
                studentNameForLog = await fetchStudentName(ledgerRecord.student_id);
            }

            if (request.actionType === 'UPDATE') {
                const updateData = Object.keys(cleanedFields).length > 0 ? cleanedFields : rawData;
                const updatedDoc = await StudentFeeInstallment.findByIdAndUpdate(
                    ledgerId, 
                    { $set: updateData },
                    { new: true }
                );
                if (updatedDoc) executionMessage = "Fee Ledger updated successfully.";
            }
        }

        // 4. STUDENT MODULE
        else if (normalizedModule === 'student' || normalizedModule === 'students' || normalizedModule === 'finance') {
            const studentId = request.payload?.studentId || request.targetStudents?.[0];
            entityId = studentId;
            studentNameForLog = await fetchStudentName(studentId);

            if (request.actionType === 'DELETE') {
                await Student.findByIdAndDelete(studentId);
                executionMessage = "Student record deleted successfully.";
            } else if (request.actionType === 'UPDATE') {
                await Student.findByIdAndUpdate(studentId, { $set: cleanedFields });
                executionMessage = "Student details updated successfully.";
            }
        }

        // Finalize Approval
        request.status = 'APPROVED';
        request.approvalOTP = undefined;
        request.otpExpires = undefined;
        await request.save();
        console.log("✅ Execution and Approval complete.");

        // Audit Logging
        await createAuditLog({
            userId: req.user._id,
            userName: req.user.name,
            moduleName: request.module.toUpperCase(),
            actionPerformed: `OTP Verified. Executed ${request.actionType} for student ${studentNameForLog}.`,
            ipAddress: req.ip,
        }).catch(err => console.error("[Audit] Log failed:", err.message));

        res.status(200).json({ 
            success: true, 
            message: executionMessage,
            entityId: entityId 
        });

    } catch (error) {
        console.error("🔥 CRITICAL VERIFY ERROR:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Fetch all approval requests for history
 */
export const getAllApprovals = async (req, res) => {
    try {
        const { page = 1, limit = 50 } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const totalApprovals = await Approval.countDocuments();

        const approvals = await Approval.find()
            .populate('requestedBy', 'name email')
            .populate('targetStudents', 'full_name') // populate 'full_name' for display
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        res.status(200).json({
            success: true,
            count: approvals.length,
            total: totalApprovals,
            page: parseInt(page),
            pages: Math.ceil(totalApprovals / parseInt(limit)),
            data: approvals
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};