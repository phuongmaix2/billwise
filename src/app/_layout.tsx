import { Stack } from "expo-router";

import { configureNotificationHandler } from "../features/debt-notifications/debtNotifications";

configureNotificationHandler();

export default function RootLayout() {
    return (
        <Stack>
            <Stack.Screen
                name="index"
                options={{ title: "BillWise" }}
            />
            <Stack.Screen
                name="groups/index"
                options={{ title: "My Groups" }}
            />
            <Stack.Screen
                name="groups/[id]"
                options={{ title: "Group Details" }}
            />
            <Stack.Screen
                name="groups/addExpense"
                options={{ title: "Add Expense" }}
            />
            <Stack.Screen
                name="register"
                options={{ title: "Create Account" }}
            />
        </Stack>
    );
}