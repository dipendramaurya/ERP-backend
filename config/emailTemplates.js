/**
 * 1. FEE REMINDER TEMPLATE
 * Sent to: Student and Parent
 * UPDATED: Added paymentUrl parameter logic to show/hide button
 */
export const getFeeReminderTemplate = (studentName, amount, dueDate, daysLeft, paymentUrl) => {
  // Frontend URL according to environment
  const dashboardLink = process.env.FRONTEND_URL || "http://localhost:5173";
  
  // Formatting amount for Indian Currency (e.g., 10,000 instead of 10000)
  const formattedAmount = Number(amount).toLocaleString('en-IN');

  // Logic: Button tabhi dikhega jab paymentUrl exist karega
  // Agar paymentUrl nahi hai, toh empty string return hogi
  const paymentButtonHtml = paymentUrl 
    ? `<div style="text-align: center; margin-top: 30px;">
        <a href="${paymentUrl}" style="background: #1e293b; color: white; padding: 12px 25px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Pay via Student Portal</a>
      </div>` 
    : "";

  return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 20px auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
      <div style="background: #1e293b; color: white; padding: 25px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; letter-spacing: 1px;">LBS Admissions ERP</h1>
        <p style="margin: 5px 0 0 0; opacity: 0.8; font-size: 14px;">Fee Payment Notification</p>
      </div>

      <div style="padding: 30px; color: #334155; line-height: 1.6;">
        <p style="font-size: 16px;">Dear <b>${studentName}</b>,</p>
        
        <p>We hope you are having a productive academic session. This is a <b>friendly reminder</b> regarding your upcoming fee installment. Please ensure the payment is cleared by the due date to maintain <b>uninterrupted access</b> to the student portal, library, and campus services.</p>
        
        <div style="background: #fff1f2; padding: 20px; border-left: 6px solid #e11d48; margin: 25px 0; border-radius: 4px;">
          <p style="margin: 0 0 10px 0; font-size: 15px;"><b>Amount Payable:</b> <span style="color: #1e293b; font-weight: bold;">₹${formattedAmount}</span></p>
          <p style="margin: 0 0 10px 0; font-size: 15px;"><b>Due Date:</b> <span style="color: #1e293b; font-weight: bold;">${dueDate}</span></p>
          <p style="margin: 0; font-size: 16px; color: #be123c;"><b>Urgency:</b> Payment due in ${daysLeft} day(s)</p>
        </div>

        <p style="font-size: 14px; color: #64748b;"><i>Note: If you have already made the payment, please disregard this email or share the transaction details with the accounts office.</i></p>
        
        ${paymentButtonHtml}
      </div>

      <div style="background: #f8fafc; text-align: center; padding: 20px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
        <p style="margin: 0 0 5px 0;"><b>Lal Bahadur Shastri Institute of Management & Technology</b></p>
        <p style="margin: 0;">Accounts Helpline: +91-XXXXXXXXXX | accounts@lbs.edu</p>
        <p style="margin: 10px 0 0 0;">© 2026 LBS ERP System • Automated Notification</p>
      </div>
    </div>
  `;
};

/**
 * 2. PAYMENT RECEIPT TEMPLATE
 * Sent to: Student, Parent, and Accounts Head
 */
export const getReceiptEmailTemplate = (studentName, paymentDetails) => {
  const formattedAmount = Number(paymentDetails.amount).toLocaleString('en-IN');
  
  return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 20px auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
      <div style="background: #0f172a; color: white; padding: 25px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; letter-spacing: 1px;">LBS Admissions ERP</h1>
        <p style="margin: 5px 0 0 0; opacity: 0.8; font-size: 14px;">Payment Confirmation Receipt</p>
      </div>

      <div style="padding: 30px; color: #334155; line-height: 1.6;">
        <p style="font-size: 16px;">Dear <b>${studentName}</b>,</p>
        
        <p>Thank you for your payment. Your transaction has been successfully processed. Please find your official <b>fee receipt attached</b> to this email for your records.</p>
        
        <div style="background: #f0fdf4; padding: 20px; border-left: 6px solid #16a34a; margin: 25px 0; border-radius: 4px;">
          <p style="margin: 0 0 10px 0; font-size: 15px;"><b>Receipt Number:</b> <span style="color: #0f172a;">${paymentDetails.receipt_no}</span></p>
          <p style="margin: 0 0 10px 0; font-size: 15px;"><b>Amount Paid:</b> <span style="color: #0f172a; font-weight: bold;">₹${formattedAmount}</span></p>
          <p style="margin: 0 0 10px 0; font-size: 15px;"><b>Payment Date:</b> <span style="color: #0f172a;">${paymentDetails.date}</span></p>
          <p style="margin: 0; font-size: 16px; color: #16a34a; font-weight: bold;">Status: Transaction Successful</p>
        </div>

        <p style="font-size: 14px; color: #64748b;">This is a system-generated receipt. A copy has been automatically forwarded to the Accounts Head for audit purposes.</p>
      </div>

      <div style="background: #f8fafc; text-align: center; padding: 20px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
        <p style="margin: 0 0 5px 0;"><b>Lal Bahadur Shastri Institute of Management & Technology</b></p>
        <p style="margin: 0;">For any discrepancies, please contact the Accounts Office.</p>
        <p style="margin: 10px 0 0 0;">© 2026 LBS ERP System • Automated Transaction Notification</p>
      </div>
    </div>
  `;
};