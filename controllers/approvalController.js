import Approval from '../models/approvalModel.js';
import { createAuditLog } from "../services/auditLogService.js";
import { sendEmail } from "../config/brevo.js";
import StudentPayment from "../models/studentPaymentModel.js";
import Student from "../models/studentModel.js";

/**
 * @desc    Create a new approval request & Send OTP via Brevo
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

        // --- SEND EMAIL NOTIFICATION VIA BREVO ---
        const emailSubject = `Approval Required: ${actionType} - LBS ERP`;
        
        // Using req.user.name instead of email for better personalization
        const requesterName = req.user.name || "Administrator";
        
        const emailHtml = `
            <div style="font-family: sans-serif; padding: 20px; color: #333; border: 1px solid #ddd; border-radius: 8px;">
                <h2 style="color: #d9534f;">LBS Admissions ERP - Security</h2>
                <p>Hello <strong>${requesterName}</strong>,</p>
                <p>A request has been initiated for <strong>${actionType}</strong> in the <strong>${module}</strong> module.</p>
                <div style="background-color: #f8f9fa; padding: 15px; border-left: 4px solid #d9534f; margin: 20px 0;">
                    <p style="margin: 0;"><strong>Reason:</strong> ${reason}</p>
                </div>
                <p>Your One-Time Password (OTP) for this approval is:</p>
                <h1 style="background: #eee; padding: 10px; display: inline-block; letter-spacing: 5px; color: #333;">${otp}</h1>
                <p style="font-size: 0.9em; color: #666;">This OTP will expire in 10 minutes.</p>
                <hr style="border: 0; border-top: 1px solid #eee;" />
                <p style="font-size: 0.8em;">Security Alert: If you didn't request this, please secure your account.</p>
            </div>
        `;

        try {
            await sendEmail(req.user.email, emailSubject, emailHtml);
            console.log(`[Email] OTP sent successfully to: ${req.user.email}`);
        } catch (mailErr) {
            console.error("<<<< ERROR: BREVO EMAIL FAILED >>>>", mailErr.message);
        }

        // 3. AUDIT LOGGING (Fixed: Using req.user.name)
        try {
            await createAuditLog({
                userId: req.user._id,
                userName: req.user.name, // FIXED: Now uses user name instead of email
                moduleName: "Approvals",
                actionPerformed: `New ${actionType} request initiated for ${module}. OTP sent.`,
                ipAddress: req.ip,
            });
        } catch (err) {
            console.error("[Audit] Log failed:", err.message);
        }

        res.status(201).json({ 
            success: true, 
            message: 'Approval request submitted. Please check your email for OTP.',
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

        // --- DYNAMIC EXECUTION ---
        
        // 1. Case: DELETE PAYMENT
        if (request.actionType === 'DELETE' && (request.module === 'Payment' || request.module === 'Payments')) {
            const paymentId = request.payload?.paymentId;
            if (paymentId) {
                await StudentPayment.findByIdAndDelete(paymentId);
                executionMessage = "Payment record deleted successfully.";
            }
        }

        // 2. Case: DELETE STUDENT 
        if (request.actionType === 'DELETE' && (request.module === 'Student' || request.module === 'Students')) {
            const studentId = request.payload?.studentId;
            if (studentId) {
                await Student.findByIdAndDelete(studentId);
                executionMessage = "Student record deleted successfully.";
                console.log(`[Action] Success: Student ${studentId} deleted via Approval.`);
            }
        }

        // 4. Update Approval Status
        request.status = 'APPROVED';
        request.approvalOTP = undefined;
        request.otpExpires = undefined;
        await request.save();

        // 5. AUDIT LOGGING (Fixed: Using req.user.name)
        await createAuditLog({
            userId: req.user._id,
            userName: req.user.name, // FIXED: Now uses user name
            moduleName: "Approvals",
            actionPerformed: `OTP Verified. Executed ${request.actionType} for ${request.module}.`,
            ipAddress: req.ip,
        });

        res.status(200).json({ 
            success: true, 
            message: executionMessage,
            entityId: request.payload?.studentId || request.payload?.paymentId 
        });

    } catch (error) {
        console.error("[Verify] Critical Error:", error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Fetch all approval requests for history
 * @route   GET /api/approvals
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