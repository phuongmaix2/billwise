import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";

export type ReportExpense = {
    description: string;
    payerUsername: string;
    amount: number;
    currency: string;
    expenseDate: string;
    category: string;
};

export type ReportBalance = {
    username: string;
    balance: number;
};

export type ReportDebt = {
    from: string;
    to: string;
    amount: number;
};

export type ReportSpending = {
    label: string;
    total: number;
};

export type GroupReportData = {
    groupName: string;
    currency: string;
    memberNames: string[];
    expenses: ReportExpense[];
    balances: ReportBalance[];
    debts: ReportDebt[];
    spending: ReportSpending[];
    generatedBy?: string;
};

// A4 at 72 PPI.
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

function escapeHtml(value: string) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatMoney(value: number, currency: string) {
    return `${Number(value).toFixed(2)} ${escapeHtml(currency)}`;
}

function formatDate(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return escapeHtml(value);
    }

    return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

function capitalize(value: string) {
    return value.charAt(0) + value.slice(1).toLowerCase();
}

export function buildGroupReportHtml(data: GroupReportData) {
    const { currency } = data;
    const total = data.expenses.reduce(
        (sum, expense) => sum + Number(expense.amount),
        0
    );
    const sortedExpenses = [...data.expenses].sort(
        (first, second) =>
            new Date(second.expenseDate).getTime() -
            new Date(first.expenseDate).getTime()
    );
    const sortedSpending = [...data.spending].sort(
        (first, second) => Number(second.total) - Number(first.total)
    );

    const expenseRows =
        sortedExpenses.length === 0
            ? `<tr><td colspan="5" class="empty">No expenses yet.</td></tr>`
            : sortedExpenses
                  .map(
                      (expense) => `
                <tr>
                    <td>${formatDate(expense.expenseDate)}</td>
                    <td>${escapeHtml(expense.description)}</td>
                    <td>${escapeHtml(capitalize(expense.category))}</td>
                    <td>${escapeHtml(expense.payerUsername)}</td>
                    <td class="num">${formatMoney(expense.amount, expense.currency || currency)}</td>
                </tr>`
                  )
                  .join("");

    const balanceRows = data.balances
        .map((item) => {
            const value = Number(item.balance);
            const className =
                value > 0.005 ? "positive" : value < -0.005 ? "negative" : "";
            const status =
                value > 0.005 ? "Gets back" : value < -0.005 ? "Owes" : "Settled";

            return `
                <tr>
                    <td>${escapeHtml(item.username)}</td>
                    <td>${status}</td>
                    <td class="num ${className}">${value > 0 ? "+" : ""}${formatMoney(value, currency)}</td>
                </tr>`;
        })
        .join("");

    const debtRows =
        data.debts.length === 0
            ? `<tr><td colspan="3" class="empty">All settled up – no one owes anything.</td></tr>`
            : data.debts
                  .map(
                      (debt) => `
                <tr>
                    <td>${escapeHtml(debt.from)}</td>
                    <td>${escapeHtml(debt.to)}</td>
                    <td class="num">${formatMoney(debt.amount, currency)}</td>
                </tr>`
                  )
                  .join("");

    const spendingRows =
        sortedSpending.length === 0
            ? `<tr><td colspan="3" class="empty">No spending data yet.</td></tr>`
            : sortedSpending
                  .map((item) => {
                      const itemTotal = Number(item.total);
                      const percentage =
                          total > 0 ? Math.min((itemTotal / total) * 100, 100) : 0;

                      return `
                <tr>
                    <td>${escapeHtml(capitalize(item.label))}</td>
                    <td>
                        <div class="bar"><div class="bar-fill" style="width:${percentage.toFixed(1)}%"></div></div>
                    </td>
                    <td class="num">${formatMoney(itemTotal, currency)} <span class="muted">(${percentage.toFixed(0)}%)</span></td>
                </tr>`;
                  })
                  .join("");

    const generatedAt = new Date().toLocaleString();

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
    @page { margin: 32px; }
    * { box-sizing: border-box; }
    body {
        font-family: -apple-system, "Helvetica Neue", Roboto, Arial, sans-serif;
        color: #101828;
        font-size: 11px;
        margin: 0;
        padding: 0;
    }
    .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        border-bottom: 2px solid #2F6BEB;
        padding-bottom: 12px;
        margin-bottom: 16px;
    }
    .brand { color: #2F6BEB; font-weight: 800; font-size: 13px; }
    h1 { font-size: 22px; margin: 4px 0 0; }
    h2 {
        font-size: 14px;
        margin: 20px 0 8px;
        color: #101828;
    }
    .muted { color: #667085; }
    .stats { display: flex; gap: 12px; margin-bottom: 8px; }
    .stat {
        flex: 1;
        border: 1px solid #E4E7EC;
        border-radius: 8px;
        padding: 10px 12px;
        background: #F6F7FB;
    }
    .stat-label { color: #667085; font-size: 10px; text-transform: uppercase; }
    .stat-value { font-size: 16px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th {
        text-align: left;
        font-size: 10px;
        text-transform: uppercase;
        color: #667085;
        border-bottom: 1px solid #E4E7EC;
        padding: 6px 8px;
    }
    td { border-bottom: 1px solid #F0F1F4; padding: 6px 8px; vertical-align: middle; }
    tr { page-break-inside: avoid; }
    .num { text-align: right; white-space: nowrap; }
    .positive { color: #008A70; font-weight: 700; }
    .negative { color: #D92D20; font-weight: 700; }
    .empty { text-align: center; color: #667085; padding: 12px; }
    .bar { height: 8px; background: #E8F0FF; border-radius: 4px; overflow: hidden; }
    .bar-fill { height: 8px; background: #2F6BEB; }
    .footer { margin-top: 24px; color: #667085; font-size: 9px; text-align: center; }
</style>
</head>
<body>
    <div class="header">
        <div>
            <div class="brand">BillWise · Group report</div>
            <h1>${escapeHtml(data.groupName)}</h1>
            <div class="muted">Members: ${escapeHtml(data.memberNames.join(", ") || "–")}</div>
        </div>
        <div class="muted" style="text-align:right">
            Generated ${escapeHtml(generatedAt)}
            ${data.generatedBy ? `<br/>by ${escapeHtml(data.generatedBy)}` : ""}
        </div>
    </div>

    <div class="stats">
        <div class="stat">
            <div class="stat-label">Total spent</div>
            <div class="stat-value">${formatMoney(total, currency)}</div>
        </div>
        <div class="stat">
            <div class="stat-label">Expenses</div>
            <div class="stat-value">${data.expenses.length}</div>
        </div>
        <div class="stat">
            <div class="stat-label">Open payments</div>
            <div class="stat-value">${data.debts.length}</div>
        </div>
    </div>

    <h2>Member balances</h2>
    <table>
        <thead><tr><th>Member</th><th>Status</th><th class="num">Balance</th></tr></thead>
        <tbody>${balanceRows}</tbody>
    </table>

    <h2>Who owes whom</h2>
    <table>
        <thead><tr><th>From</th><th>To</th><th class="num">Amount</th></tr></thead>
        <tbody>${debtRows}</tbody>
    </table>

    <h2>Spending by category</h2>
    <table>
        <thead><tr><th>Category</th><th style="width:45%"></th><th class="num">Total</th></tr></thead>
        <tbody>${spendingRows}</tbody>
    </table>

    <h2>All expenses</h2>
    <table>
        <thead>
            <tr><th>Date</th><th>Description</th><th>Category</th><th>Paid by</th><th class="num">Amount</th></tr>
        </thead>
        <tbody>${expenseRows}</tbody>
    </table>

    <div class="footer">Created with BillWise</div>
</body>
</html>`;
}

function buildFileName(groupName: string) {
    const safeName =
        groupName
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .replace(/[^a-zA-Z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 40) || "group";
    const date = new Date().toISOString().slice(0, 10);

    return `BillWise-${safeName}-${date}.pdf`;
}

/** Renders the report to a PDF and opens the system share sheet. */
export async function exportGroupReport(data: GroupReportData) {
    if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing is not available on this device.");
    }

    const { uri } = await Print.printToFileAsync({
        html: buildGroupReportHtml(data),
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        margins: { top: 32, bottom: 32, left: 32, right: 32 },
    });

    // Give the file a readable name, so it shows up nicely in Mail, Zalo...
    const generated = new File(uri);
    const named = new File(Paths.cache, buildFileName(data.groupName));

    let shareUri = uri;

    try {
        await generated.move(named, { overwrite: true });
        shareUri = generated.uri;
    } catch {
        // Fall back to the generated name if renaming fails.
    }

    await Sharing.shareAsync(shareUri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: `Share ${data.groupName} report`,
    });
}
