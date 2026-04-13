// import axios from "axios";

// export const sendWhatsAppOTP = async (phoneNumber, otp) => {
//   try {
//     await axios.post(
//       "https://crmapi.karvatech.com/api/meta/v19.0/324576664062177/messages",
//       {
//         to: phoneNumber,
//         recipient_type: "individual",
//         type: "template",
//         template: {
//           language: {
//             policy: "deterministic",
//             code: "en",
//           },
//           name: "authentication",
//           components: [
//             {
//               type: "body",
//               parameters: [
//                 {
//                   type: "text",
//                   text: otp,
//                 },
//               ],
//             },
//             {
//               type: "button",
//               sub_type: "url",
//               index: 0,
//               parameters: [
//                 {
//                   type: "text",
//                   text: otp,
//                 },
//               ],
//             },
//           ],
//         },
//       },
//       {
//         headers: {
//           Authorization:
//             "Bearer fEe42kIznDDPfbotez7w1d0ViHA3AhEjf2lCyT9ARqVn6GMnm0ovZio3atsS2JF3wQi2HUBHbWNJCiLhPUESbEMI37yRthFSCg3Hq4ltmoDngw3Y0rTUPUMvREFTSAiI",
//           "Content-Type": "application/json",
//         },
//       }
//     );
//   } catch (error) {
//     console.error("WhatsApp OTP Error:", error.message);
//   }
// };