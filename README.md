# BillWise

BillWise is a mobile expense-sharing application for managing shared expenses between groups of people.

## Main features

- User registration and login
- Create and manage expense groups
- Add and remove group members
- Add expenses with:
  - Equal split
  - Percentage split
  - Custom amount split
- Edit and delete expenses
- Select an expense date
- View individual expense details
- View balances between members
- Mark debts as settled
- View spending by category
- Owner-only group and member management

## Technologies

- React Native
- Expo SDK 58
- Expo Router
- TypeScript
- Expo Haptics
- React Native Safe Area Context
- React Native DateTimePicker
- React Native KeyboardAvoidingView
- Spring Boot REST API
- Database persistence

## Device APIs

The application uses several device-related APIs:

- `expo-haptics` provides success feedback after creating or editing expenses, creating groups, and settling debts.
- `@react-native-community/datetimepicker` allows users to select the date of an expense.
- `KeyboardAvoidingView` prevents the keyboard from covering form controls.
- `SafeAreaView` handles device safe areas on iOS and Android.
- Native `Alert` dialogs are used for confirmations and destructive actions.

## Data persistence

User accounts, groups, members, expenses, balances, settlements, and reports are persisted through the backend REST API and database.

## Installation

Install dependencies:

```bash
npm install
```

Create a `.env` file in the project root:

```env
EXPO_PUBLIC_API_URL=https://backend-project-uxb9.onrender.com
```

Start the application:

```bash
npx expo start
```

## Project structure

```text
src/
├── app/
│   ├── index.tsx
│   ├── register.tsx
│   └── groups/
├── services/
│   └── api.ts
└── theme.ts
```

## Backend

The mobile application communicates with the BillWise backend through REST API endpoints.

Backend URL:

https://backend-project-uxb9.onrender.com

## Source code

Mobile repository:

https://github.com/phuongmaix2/billwise

## Testing

The main flows to test are:

1. Register and log in.
2. Create a group.
3. Add group members.
4. Create an expense with equal, percentage, and custom splits.
5. Edit and delete an expense.
6. View balances and settle debts.
7. Test owner-only actions.
8. Log out and log in again.