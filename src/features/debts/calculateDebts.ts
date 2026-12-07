export type BalanceInput = {
    username: string;
    balance: number;
};

export type DebtSuggestion = {
    from: string;
    to: string;
    amount: number;
};

/**
 * Turns per-member balances into a minimal list of "who pays whom".
 * Positive balance = gets money back, negative = owes money.
 */
export function calculateDebts(
    balances: BalanceInput[]
): DebtSuggestion[] {
    const creditors = balances
        .map((item) => ({
            username: item.username,
            amount: Number(item.balance),
        }))
        .filter((item) => item.amount > 0.005);

    const debtors = balances
        .map((item) => ({
            username: item.username,
            amount: -Number(item.balance),
        }))
        .filter((item) => item.amount > 0.005);

    const debts: DebtSuggestion[] = [];

    let debtorIndex = 0;
    let creditorIndex = 0;

    while (
        debtorIndex < debtors.length &&
        creditorIndex < creditors.length
    ) {
        const debtor = debtors[debtorIndex];
        const creditor = creditors[creditorIndex];

        const amount = Math.min(
            debtor.amount,
            creditor.amount
        );

        debts.push({
            from: debtor.username,
            to: creditor.username,
            amount,
        });

        debtor.amount -= amount;
        creditor.amount -= amount;

        if (debtor.amount <= 0.005) {
            debtorIndex += 1;
        }

        if (creditor.amount <= 0.005) {
            creditorIndex += 1;
        }
    }

    return debts;
}
