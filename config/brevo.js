import SibApiV3Sdk from "sib-api-v3-sdk";
import dotenv from "dotenv";

dotenv.config();

const defaultClient = SibApiV3Sdk.ApiClient.instance;
const apiKey = defaultClient.authentications["api-key"];
apiKey.apiKey = process.env.BREVO_API_KEY;

const apiInstance = new SibApiV3Sdk.TransactionalEmailsApi();

/**
 * Named as 'sendEmail' to match the function call expected by the controller.
 * Sends a transactional email using the Brevo (formerly Sendinblue) API.
 */
export const sendEmail = async (toEmail, subject, htmlContent) => {
  const sendSmtpEmail = {
    to: [{ email: toEmail }],
    sender: { email: process.env.BREVO_SENDER_EMAIL, name: "LBS ERP" },
    subject: subject, // Dynamic email subject
    htmlContent: htmlContent, // Dynamic HTML content
  };

  return apiInstance.sendTransacEmail(sendSmtpEmail);
};