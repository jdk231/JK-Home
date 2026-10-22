export type HouseholdUser = {
  id: string;
  accountId: string;
  name: string;
  email: string;
  role: "admin" | "member";
};
