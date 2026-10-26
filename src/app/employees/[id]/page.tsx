import EmployeeDetailClient from "./EmployeeDetailClient";

export async function generateStaticParams() {
  return [{ id: "me" }];
}

export default function EmployeeDetailPage() {
  return <EmployeeDetailClient />;
}
