import Approval from '../models/approvalModel.js';
import User from '../models/userModel.js'; // Added User model import
import { createAuditLog } from "../services/auditLogService.js";
import { sendEmail } from "../config/brevo.js";
import StudentPayment from "../models/studentPaymentModel.js";
import Student from "../models/studentModel.js";
import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";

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

        // 1. Validation
        if (!targetStudents || targetStudents.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: "Please select at least one student." 
            });
        }

        // --- FETCH ADMIN DETAILS ---
        // Specifically finding the user with role 'Admin'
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
            targetStudents,
            module,
            actionType,
            payload,
            reason,
            approvalOTP: otp,
            otpExpires: otpExpires
        });

        const savedRequest = await newRequest.save();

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
            // OTP is sent to adminUser.email instead of req.user.email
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
                moduleName: "Approvals",
                actionPerformed: `New ${actionType} request initiated for ${module}. OTP sent to Admin.`,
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
        const request = await Approval.findById(approvalId);

        if (!request) return res.status(404).json({ success: false, message: "Approval request not found." });
        if (request.status !== 'PENDING') return res.status(400).json({ success: false, message: "Already processed." });
        if (request.approvalOTP !== otp) return res.status(400).json({ success: false, message: "Invalid OTP." });
        if (new Date() > request.otpExpires) return res.status(400).json({ success: false, message: "OTP expired." });

        let executionMessage = "Action approved successfully.";
        const normalizedModule = request.module?.toLowerCase();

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

        // 1. PAYMENT CASE
        if (normalizedModule === 'payment' || normalizedModule === 'payments') {
            const paymentId = request.payload?.paymentId || request.payload?.oldData?.paymentId || request.payload?.oldData?._id || request.payload?.newData?.paymentId || request.payload?.newData?._id;
            entityId = paymentId;
            
            if (!paymentId) return res.status(400).json({ success: false, message: "Payment id is missing." });

            if (request.actionType === 'DELETE') {
                await StudentPayment.findByIdAndDelete(paymentId);
                executionMessage = "Payment record deleted successfully.";
            } else if (request.actionType === 'UPDATE') {
                await StudentPayment.findByIdAndUpdate(paymentId, { $set: cleanedFields });
                executionMessage = "Payment record updated successfully.";
            }
        }

        // 2. SOURCE ATTRIBUTION CASE
        if (normalizedModule === 'source attribution') {
            const attributionId = request.payload?.sourceAttributionId || request.payload?.oldData?.sourceAttributionId || request.payload?.newData?.sourceAttributionId;
            entityId = attributionId;

            if (!attributionId) return res.status(400).json({ success: false, message: "Source attribution id is missing." });

            await StudentSourceAttribution.findByIdAndUpdate(attributionId, { $set: cleanedFields });
            executionMessage = "Source attribution updated successfully.";
        }

        // 3. STUDENT CASE
        if (normalizedModule === 'student' || normalizedModule === 'students') {
            const studentId = request.payload?.studentId || request.targetStudents?.[0];
            entityId = studentId;

            if (!studentId) return res.status(400).json({ success: false, message: "Student id is missing." });

            if (request.actionType === 'DELETE') {
                await Student.findByIdAndDelete(studentId);
                executionMessage = "Student record deleted successfully.";
            } else if (request.actionType === 'UPDATE') {
                await Student.findByIdAndUpdate(studentId, { $set: cleanedFields });
                executionMessage = "Student details updated successfully.";
            }
        }

        // 4. Update Approval Status
        request.status = 'APPROVED';
        request.approvalOTP = undefined;
        request.otpExpires = undefined;
        await request.save();

        // 5. AUDIT LOGGING
        await createAuditLog({
            userId: req.user._id,
            userName: req.user.name,
            moduleName: "Approvals",
            actionPerformed: `OTP Verified. Executed ${request.actionType} for ${request.module}.`,
            ipAddress: req.ip,
        });

        res.status(200).json({ 
            success: true, 
            message: executionMessage,
            entityId: entityId 
        });

    } catch (error) {
        console.error("[Verify] Critical Error:", error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Fetch all approval requests for history
 */
export const getAllApprovals = async (req, res) => {
    try {
        const approvals = await Approval.find()
            .populate('requestedBy', 'name email')
            .populate('targetStudents', 'full_name')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: approvals.length,
            data: approvals
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};