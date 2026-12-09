import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

export async function GET() {
  const headers = [
    "Invoice Number",
    "Customer Name",
    "Customer Phone",
    "Invoice Date",
    "Due Date",
    "Amount",
    "Notes",
  ];
  const sample = [
    ["DP/24-25/1001", "Shree Electricals", "+91 9876543210", "2025-11-01", "2025-12-01", "48500", "Delivery against PO 2234"],
    ["DP/24-25/1002", "Bharat Traders", "+91 9876500000", "2025-11-05", "2025-12-05", "125000", ""],
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...sample]);
  ws["!cols"] = headers.map(() => ({ wch: 20 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Invoices");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="duespilot-invoice-import-template.xlsx"',
    },
  });
}
