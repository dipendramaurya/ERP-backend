import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

// Convert number to words
const numberToWords = (num) => {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ',
    'Eighteen ', 'Nineteen '];

  const b = ['', '', 'Twenty ', 'Thirty ', 'Forty ', 'Fifty ', 'Sixty ', 'Seventy ', 'Eighty ', 'Ninety '];

  if ((num = num.toString()).length > 9) return 'Overflow';

  let n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);

  if (!n) return '';

  let str = '';

  str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + a[n[1][1]]) + 'Crore ' : '';
  str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + a[n[2][1]]) + 'Lakh ' : '';
  str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + a[n[3][1]]) + 'Thousand ' : '';
  str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + a[n[4][1]]) + 'Hundred ' : '';

  str += (n[5] != 0)
    ? ((str !== '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + a[n[5][1]]) + 'Rupees Only'
    : 'Rupees Only';

  return str;
};

// HELPER: CORE DESIGN LOGIC (Don't repeat code)
const drawReceiptDesign = (doc, receipt) => {
  const startX = 40;
  const startY = 40;
  const width = 515;

  const items = receipt.fee_receipt_items || [];
  const rowHeight = 20;

  const headerHeight = 95;
  const infoHeight = 110;
  const tableHeight = (items.length + 2) * rowHeight;
  const footerHeight = 110;

  const finalHeight = headerHeight + infoHeight + tableHeight + footerHeight;

  // MAIN BORDER
  doc.rect(startX, startY, width, finalHeight).stroke();

  // HEADER
  const logoPath = path.join(process.cwd(), "public", "logo.png");

  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, startX + 10, startY + 10, { width: 55 });
  }

  doc.font("Helvetica-Bold").fontSize(12);

  doc.text(
    "LAL BAHADUR SHASTRI INSTITUTE OF MANAGEMENT &",
    startX + 70,
    startY + 15,
    { width: 430, align: "center" }
  );

  doc.text(
    "DEVELOPMENT STUDIES",
    startX + 70,
    startY + 30,
    { width: 430, align: "center" }
  );

  doc.font("Helvetica").fontSize(9);

  doc.text(
    "Phone : 7309299955",
    startX + 70,
    startY + 55,
    { width: 430, align: "center" }
  );

  doc.font("Helvetica-Bold")
    .fontSize(10)
    .text("RECEIPT", startX + 70, startY + 72, {
      width: 430,
      align: "center",
    });

  doc.moveTo(startX, startY + headerHeight)
    .lineTo(startX + width, startY + headerHeight)
    .stroke();

  // STUDENT INFO
  const infoY = startY + headerHeight + 10;

  const student = receipt.student_id || {};
  const course = student.course_id || {};

  const dateVal = receipt.receipt_date
    ? new Date(receipt.receipt_date).toLocaleDateString("en-GB")
    : new Date().toLocaleDateString("en-GB");

  const monthName = new Date(receipt.receipt_date)
    .toLocaleString("en-US", { month: "long" });

  doc.font("Helvetica").fontSize(9);

  doc.text(`Receipt No. : ${receipt.receipt_no}`, startX + 10, infoY);
  doc.text(`Date : ${dateVal}`, startX + 320, infoY);

  doc.text(`Admission No. : ${student.admission_no || ""}`, startX + 10, infoY + 18);

  doc.text(`Course : ${course?.course_name || ""}`, startX + 320, infoY + 18);

  doc.text(`Student Name : ${student.full_name?.toUpperCase() || ""}`, startX + 10, infoY + 36);

  doc.text(`Session : ${student.session || "2025-2026"}`, startX + 320, infoY + 36);

  doc.text(`Father's Name : ${student.father_name?.toUpperCase() || ""}`, startX + 10, infoY + 54);

  doc.text(`Mother's Name : ${student.mother_name?.toUpperCase() || ""}`, startX + 320, infoY + 54);

  doc.text(`Department : ${course?.department || ""}`, startX + 320, infoY + 72);

  // FIXED SEMESTER
  doc.text(`Semester : ${receipt.semester || "I YEAR"}`, startX + 320, infoY + 90);

  // TABLE
  const tableStartY = startY + headerHeight + infoHeight;

  const col1 = startX;
  const col2 = startX + 300;
  const col3 = startX + 410;
  const col4 = startX + width;

  doc.moveTo(col1, tableStartY)
    .lineTo(col4, tableStartY)
    .stroke();

  doc.font("Helvetica-Bold");

  doc.text("PARTICULARS", col1 + 10, tableStartY + 5);
  doc.text("FEES MONTH", col2 + 5, tableStartY + 5);
  doc.text("AMOUNT", col3 + 5, tableStartY + 5);

  doc.moveTo(col1, tableStartY + rowHeight)
    .lineTo(col4, tableStartY + rowHeight)
    .stroke();

  let currentY = tableStartY + rowHeight;
  let total = 0;

  doc.font("Helvetica");

  items.forEach((item) => {
    total += item.amount;
    doc.text(item.fee_head, col1 + 10, currentY + 5);
    doc.text(monthName, col2 + 5, currentY + 5);
    doc.text(item.amount.toFixed(2), col3, currentY + 5, {
      width: 95,
      align: "right"
    });
    doc.moveTo(col1, currentY + rowHeight)
      .lineTo(col4, currentY + rowHeight)
      .stroke();
    currentY += rowHeight;
  });

  doc.font("Helvetica-Bold");
  doc.text("TOTAL", col1 + 10, currentY + 5);
  doc.text(total.toFixed(2), col3, currentY + 5, {
    width: 95,
    align: "right"
  });

  doc.moveTo(col1, currentY + rowHeight)
    .lineTo(col4, currentY + rowHeight)
    .stroke();

  // VERTICAL LINES
  const tableBottom = currentY + rowHeight;
  doc.moveTo(col2, tableStartY).lineTo(col2, tableBottom).stroke();
  doc.moveTo(col3, tableStartY).lineTo(col3, tableBottom).stroke();

  // FOOTER
  const footerY = tableBottom + 10;
  doc.font("Helvetica").fontSize(9);
  doc.text(`In Words : ${numberToWords(Math.floor(total))}`, startX + 10, footerY);

  doc.text(
    `Remark : ${receipt.remark || receipt.payment_mode?.toUpperCase() || ""}`,
    startX + 10,
    footerY + 15
  );

  doc.text("Transaction ID : PORTAL", startX + 10, footerY + 40);

  const transactionNo =
    receipt.payment_id?.transaction_reference ||
    receipt.payment_id?._id ||
    "N/A";

  doc.text(`Transaction Number : ${transactionNo}`, startX + 10, footerY + 55);
  doc.text("Thank you for your payment.", startX + 10, footerY + 70);

  doc.text(
    "Mode : Online Payment by PORTAL",
    startX + 300,
    footerY + 55,
    { width: 200, align: "right" }
  );

  doc.font("Helvetica-Bold")
    .fontSize(7)
    .text(
      "COMPUTER GENERATED RECEIPT SIGNATURE NOT REQUIRED",
      startX + 260,
      footerY + 70,
      { width: 240, align: "right" }
    );
};

// 1. ORIGINAL FUNCTION (For Download)
export const generateReceiptPDF = (receipt, res) => {
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  res.setHeader("Content-Disposition", `attachment; filename=receipt-${receipt.receipt_no}.pdf`);
  res.setHeader("Content-Type", "application/pdf");
  doc.pipe(res);
  
  drawReceiptDesign(doc, receipt); // Call shared design
  
  doc.end();
};

// 2. NEW FUNCTION (For Email Attachment Buffer)
export const generateReceiptBuffer = (receipt) => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    let buffers = [];

    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => {
      let pdfData = Buffer.concat(buffers);
      resolve(pdfData);
    });
    doc.on('error', reject);

    drawReceiptDesign(doc, receipt); // Call same design logic

    doc.end();
  });
};