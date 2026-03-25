import SibApiV3Sdk from "sib-api-v3-sdk";
import dotenv from "dotenv";

dotenv.config();

const defaultClient = SibApiV3Sdk.ApiClient.instance;
const apiKey = defaultClient.authentications["api-key"];
apiKey.apiKey = process.env.BREVO_API_KEY;

const apiInstance = new SibApiV3Sdk.TransactionalEmailsApi();

/**
 * 1. Simple Email (For Reminders)
 * Support single or multiple comma-separated emails
 */
export const sendEmail = async (toEmail, subject, htmlContent) => {
  // Convert comma-separated string to Brevo's array format
  const recipients = toEmail.split(',').map(email => ({ email: email.trim() }));

  const sendSmtpEmail = {
    to: recipients,
    sender: { email: process.env.BREVO_SENDER_EMAIL, name: "LBS ERP" },
    subject: subject,
    htmlContent: htmlContent,
  };

  return apiInstance.sendTransacEmail(sendSmtpEmail);
};

/**
 * 2. Email with Attachment (For Receipts)
 * Expects: { to, subject, content, attachment: { content, filename } }
 */
export const sendEmailWithAttachment = async ({ to, subject, content, attachment }) => {
  // Convert comma-separated string to Brevo's array format
  const recipients = to.split(',').map(email => ({ email: email.trim() }));

  const sendSmtpEmail = {
    to: recipients,
    sender: { email: process.env.BREVO_SENDER_EMAIL, name: "LBS ERP" },
    subject: subject,
    htmlContent: content,
    attachment: [
      {
        // SDK expects Base64 string for content
        content: attachment.content.toString('base64'),
        name: attachment.filename
      }
    ]
  };

  return apiInstance.sendTransacEmail(sendSmtpEmail);
};