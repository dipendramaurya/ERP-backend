import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const ApprovalSchema = new Schema({
  // 1. Initiator: The user who created the request (e.g., Counselor or Staff)
  requestedBy: { 
    type: Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },

  // 2. Targets: The specific student(s) affected by this request
  targetStudents: [{
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true
  }],

  // 3. Target Database Collection
  module: {
    type: String,
    required: true,
    // Added support for source attribution approvals
    enum: ['Student', 'FeeLedger', 'Payment', 'Payments', 'Source Attribution'], 
    default: 'Student'
  },

  // 4. Action Type: Categorizes the operation
  actionType: { 
    type: String, 
    // Added 'DELETE' to support your payment deletion flow
    enum: ['PROMOTION', 'WAVER', 'CANCELLATION', 'UPDATE', 'DELETE'],
    required: true 
  },

  // 5. Data Snapshot: Comparison of current state vs. the proposed changes
  payload: {
    type: Schema.Types.Mixed,
    default: {}
  },

  // 6. Justification
  reason: {
    type: String,
    required: true,
    trim: true
  },

  // --- NEW: Security Fields for OTP Verification ---
  approvalOTP: {
    type: String,
    required: false // OTP will only be generated for certain actions or roles
  },

  otpExpires: {
    type: Date,
    required: false
  },

  // 7. Workflow Status
  status: { 
    type: String, 
    enum: ['PENDING', 'APPROVED', 'REJECTED'], 
    default: 'PENDING' 
  }
}, { 
  timestamps: true 
});

// Performance optimization for dashboard queries
ApprovalSchema.index({ status: 1, requestedBy: 1 });
// Index for OTP cleanup or lookup if needed
ApprovalSchema.index({ approvalOTP: 1 });

const Approval = model('Approval', ApprovalSchema);

export default Approval;